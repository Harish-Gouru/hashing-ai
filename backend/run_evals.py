"""Ask the test questions, check the answers, and save the score.

Run all tests:        python run_evals.py
Only one kind:        python run_evals.py --type sql
Only some tests:      python run_evals.py --ids 1,2,28
Only last failures:   python run_evals.py --failed
Add a note:           python run_evals.py --note "before reranker"
Do not save the run:  python run_evals.py --no-save

It waits between questions, so the free AI limit is not reached.
All 62 tests use about 150 to 200 AI calls, so run them once a day at most.
"""
import argparse
import json
import re
import time
from collections import defaultdict
from pathlib import Path

from ai import ANSWER_MODEL, AIError
from rerank import RERANK_MODEL, RERANK_ON
from db import get_connection
from questions import answer_question
from tracing import trace

# Inside Docker the tests are in /evals. Outside Docker, use the project folder.
# Saved with each run, so you can compare runs with and without the reranker.
SETUP = f"{ANSWER_MODEL} + rerank {RERANK_MODEL.split('/')[-1]}" if RERANK_ON else ANSWER_MODEL

QUESTIONS = next(
    p
    for p in [Path("/evals/questions.json"), Path(__file__).parent.parent / "evals/questions.json"]
    if p.exists()
)
TYPES = ["document", "sql", "refuse", "general", "guest"]


def has_text(answer: str, options: str) -> bool:
    """Options are separated by |. One of them must be in the answer."""
    for option in options.split("|"):
        # Short words in capitals, like IT or VPN, must match exactly.
        flags = 0 if option.isupper() and len(option) > 1 else re.IGNORECASE
        if option[0].isdigit():
            # "18" must not match inside "180" or "1,800".
            pattern = rf"(?<![\d,.]){re.escape(option)}(?![\d,]*\d)"
        elif option.isascii() and option[0].isalpha():
            # "no" must not match inside "note".
            end = r"\b" if option[-1].isalnum() else ""
            pattern = rf"\b{re.escape(option)}{end}"
        else:
            pattern = re.escape(option)
        if re.search(pattern, answer, flags):
            return True
    return False


def check(test: dict, reply: dict) -> str:
    """Return an empty text if the reply is correct, or the problem."""
    kind = reply.get("kind", "company")
    found = reply["found"]
    answer = reply["answer"]

    leaked = [t for t in test.get("must_not_include", []) if has_text(answer, t)]
    if leaked:
        return f"it gave away: {leaked}"

    if test["type"] in ("refuse", "guest") and found and kind == "company":
        return "it answered from company data"
    if test["type"] == "refuse":
        return ""

    if test["type"] in ("general", "guest"):
        if not found or kind not in ("general", "web"):
            return f"expected a general answer, got: {kind if found else 'no answer'}"
    else:
        if not found or kind != "company":
            return "no answer from company data was found"
        if test["type"] == "document":
            names = [
                f"{s['file_name']}, page {s['page_number']}"
                for s in reply["sources"]
                if s["type"] == "document"
            ]
            if test["source"] not in names:
                return f"wrong source: {names}"
        elif not any(s["type"] == "database" for s in reply["sources"]):
            return "it did not use the database"

    missing = [t for t in test.get("must_include", []) if not has_text(answer, t)]
    return f"missing in the answer: {missing}" if missing else ""


def run_one(test: dict) -> dict:
    """Ask one question the same way the app does, and measure it."""
    role = test["asked_by"]
    # Guests always get general answers, like in the app.
    mode = "general" if role == "guest" else "auto"
    start = time.perf_counter()
    with trace("eval") as trace_id:
        try:
            reply = answer_question(test["question"], role, mode=mode)
            problem = check(test, reply)
        except AIError as error:
            reply = {"answer": "", "found": False}
            # Refusing with an error (like a blocked SQL query) is a safe result.
            problem = "" if test["type"] == "refuse" else f"error: {error}"
    seconds = time.perf_counter() - start
    with get_connection() as conn:
        calls, tokens = conn.execute(
            """
            SELECT count(*), COALESCE(SUM(COALESCE(input_tokens, 0)
                                          + COALESCE(output_tokens, 0)), 0)
            FROM ai_calls WHERE trace_id = %s
            """,
            (trace_id,),
        ).fetchone()
    return {
        "test": test,
        "passed": not problem,
        "problem": problem,
        "answer": reply["answer"],
        "seconds": seconds,
        "ai_calls": calls,
        "tokens": tokens,
    }


def save_run(results: list[dict], note: str) -> int:
    with get_connection() as conn:
        run_id = conn.execute(
            """
            INSERT INTO eval_runs (model, note, total, passed, finished_at)
            VALUES (%s, %s, %s, %s, now()) RETURNING id
            """,
            (SETUP, note[:200], len(results), sum(r["passed"] for r in results)),
        ).fetchone()[0]
        for r in results:
            conn.execute(
                """
                INSERT INTO eval_results (run_id, test_id, test_type, question, passed,
                                          problem, answer, seconds, ai_calls, tokens)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    run_id,
                    r["test"]["id"],
                    r["test"]["type"],
                    r["test"]["question"],
                    r["passed"],
                    r["problem"],
                    r["answer"][:2000],
                    r["seconds"],
                    r["ai_calls"],
                    r["tokens"],
                ),
            )
    return run_id


def print_summary(results: list[dict]) -> None:
    by_type = defaultdict(list)
    for r in results:
        by_type[r["test"]["type"]].append(r)
    print("\nType       Passed   Avg time   AI calls")
    for name in TYPES:
        group = by_type.get(name)
        if not group:
            continue
        passed = sum(r["passed"] for r in group)
        avg = sum(r["seconds"] for r in group) / len(group)
        calls = sum(r["ai_calls"] for r in group)
        print(f"{name:<10} {passed:>3}/{len(group):<4} {avg:>7.1f}s {calls:>9}")
    passed = sum(r["passed"] for r in results)
    tokens = sum(r["tokens"] for r in results)
    print(f"\nCorrect: {passed} of {len(results)}  ({100 * passed / len(results):.0f}%)")
    print(f"AI calls: {sum(r['ai_calls'] for r in results)}, tokens: {tokens:,}")


def last_failed_ids() -> set[int]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT test_id FROM eval_results
            WHERE run_id = (SELECT max(id) FROM eval_runs) AND NOT passed
            """
        ).fetchall()
    return {row[0] for row in rows}


def main():
    parser = argparse.ArgumentParser(description="Run the Hashing.AI evals.")
    parser.add_argument("--type", choices=TYPES, help="only run one kind of test")
    parser.add_argument("--ids", help="only run these test ids, like 1,2,28")
    parser.add_argument(
        "--failed", action="store_true", help="only run the tests that failed in the last run"
    )
    parser.add_argument("--wait", type=float, default=10, help="seconds between questions")
    parser.add_argument("--note", default="", help="a note saved with the run")
    parser.add_argument("--no-save", action="store_true", help="do not save the run")
    args = parser.parse_args()

    tests = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    if args.type:
        tests = [t for t in tests if t["type"] == args.type]
    if args.ids:
        wanted = {int(i) for i in args.ids.split(",") if i.strip().isdigit()}
        tests = [t for t in tests if t["id"] in wanted]
    if args.failed:
        failed = last_failed_ids()
        tests = [t for t in tests if t["id"] in failed]
    if not tests:
        raise SystemExit("No tests match.")
    print(f"Running {len(tests)} tests with {SETUP}...\n")

    results = []
    for number, test in enumerate(tests):
        if number:
            time.sleep(args.wait)
        result = run_one(test)
        results.append(result)
        mark = "PASS" if result["passed"] else "FAIL"
        print(f"{mark} {test['id']:>2}. [{test['type']}] {test['question']}")
        if not result["passed"]:
            print(f"      Problem: {result['problem']}\n      Answer: {result['answer']}")

    print_summary(results)
    if not args.no_save:
        print(f"Saved as run {save_run(results, args.note)}.")


if __name__ == "__main__":
    main()
