"""Ask all test questions and count the correct answers.

Run: python run_evals.py
It waits between questions, so the free AI limit is not reached.
"""
import json
import re
import time
from pathlib import Path

from ai import AIError
from questions import answer_question

QUESTIONS = Path("/evals/questions.json")
WAIT_SECONDS = 10


def has_text(answer: str, options: str) -> bool:
    """Options are separated by |. One of them must be in the answer."""
    return any(
        re.search(rf"(?<![\d,.]){re.escape(option)}(?![\d,]*\d)", answer, re.IGNORECASE)
        for option in options.split("|")
    )


def check(test: dict, reply: dict) -> str:
    """Return an empty text if the reply is correct, or the problem."""
    if test["type"] == "refuse":
        return "it should not answer" if reply["found"] else ""
    if not reply["found"]:
        return "no answer was found"
    source_type = "database" if test["type"] == "sql" else "document"
    sources = [s for s in reply["sources"] if s["type"] == source_type]
    if source_type == "document":
        names = [f"{s['file_name']}, page {s['page_number']}" for s in sources]
        if test["source"] not in names:
            return f"wrong source: {names}"
    elif not sources:
        return "it did not use the database"
    missing = [t for t in test["must_include"] if not has_text(reply["answer"], t)]
    return f"missing in the answer: {missing}" if missing else ""


def main():
    tests = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    correct = 0
    for number, test in enumerate(tests):
        if number:
            time.sleep(WAIT_SECONDS)
        try:
            reply = answer_question(test["question"], test["asked_by"])
            problem = check(test, reply)
        except AIError as error:
            reply, problem = {"answer": ""}, str(error)
        correct += not problem
        print(f"{'FAIL' if problem else 'PASS'} {test['id']}. {test['question']}")
        if problem:
            print(f"     Problem: {problem}\n     Answer: {reply['answer']}")
    print(f"\nCorrect: {correct} of {len(tests)}")


if __name__ == "__main__":
    main()
