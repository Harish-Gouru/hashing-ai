"""Answer one question: choose the place, find the facts, write the answer.

There are 3 kinds of answers:
- "company": from company documents or the database, with sources.
  Only these are saved as Living Answers.
- "general": from the AI's general knowledge. It never sees company data.
- "web": from a Google Search, with links to the web pages.
"""
from typing import Literal

from ai import (
    AIError,
    ModelAnswer,
    TextAnswer,
    make_plan,
    rewrite_question,
    write_answer,
    write_general_answer,
    write_web_answer,
)
from company_data import (
    tables_for_ai,
    QueryError,
    hash_result,
    run_query,
    table_as_text,
)
from documents import search_documents
from limits import LimitReached, limit_web_searches

NOT_FOUND = "I could not find this in the data you can access."
WEB_NOT_AVAILABLE = (
    "Web search is not available right now, so this answer is from general "
    "knowledge and may be out of date.\n\n"
)

Mode = Literal["auto", "company", "general"]


def answer_question(
    question: str,
    role: str,
    history: list[tuple[str, str]] | None = None,
    mode: Mode = "company",
    user_id: int | None = None,
) -> dict:
    """history holds earlier questions and answers of the same chat.

    mode "company" uses only company data, "general" never uses company data,
    and "auto" lets the AI choose.
    """
    if history:
        question = rewrite_question(question, history)
    plan = make_plan(question, tables_for_ai())
    place = plan.place
    if mode == "company" and place in ("general", "web"):
        place = "documents"
    if mode == "general" and place in ("documents", "database"):
        place = "general"

    if place == "database":
        reply = answer_from_database(question, plan.sql)
    elif place == "documents":
        reply = answer_from_documents(question, role)
        if mode == "auto" and not reply["found"]:
            # Not in company data: answer from general knowledge, clearly labelled.
            reply = answer_general(question)
    elif place == "web":
        reply = answer_web(question, user_id)
    else:
        reply = answer_general(question)
    # The full question is saved, so Living Answers can check it again later.
    return {**reply, "question": question}


def answer_general(question: str, note: str = "") -> dict:
    result = write_general_answer(question)
    return text_reply("general", note + result.answer, [])


def answer_web(question: str, user_id: int | None) -> dict:
    if user_id is not None:
        try:
            limit_web_searches(user_id)
        except LimitReached as error:
            return answer_general(question, f"{error}\n\n")
    try:
        result = write_web_answer(question)
    except AIError as error:
        print(f"Web search failed, using general knowledge: {error}")
        return answer_general(question, WEB_NOT_AVAILABLE)
    if not result.sources:
        # Google Search was not used, so this is not a web answer.
        return text_reply("general", result.answer, [])
    return web_reply(result)


def web_reply(result: TextAnswer) -> dict:
    sources = [{"type": "web", "title": title, "url": url} for title, url in result.sources]
    return text_reply("web", result.answer, sources)


def text_reply(kind: str, answer: str, sources: list[dict]) -> dict:
    return {"found": True, "kind": kind, "answer": answer[:4000], "sources": sources}


def answer_from_documents(question: str, role: str) -> dict:
    found = search_documents(question, role)
    if not found:
        return not_found()
    result = write_answer(
        question,
        [(f"{s['file_name']}, page {s['page_number']}", s["content"]) for s in found],
    )
    return build_reply(
        result,
        [
            {
                "type": "document",
                "file_name": source["file_name"],
                "page_number": source["page_number"],
                "content": source["content"],
                "document_id": source["document_id"],
                "chunk_id": source["id"],
                "source_hash": source["content_hash"],
            }
            for source in found
        ],
    )


def answer_from_database(question: str, query: str) -> dict:
    try:
        result = run_query(query)
    except QueryError as error:
        # Give the AI one chance to fix its query.
        problem = f"Query: {query}\nProblem: {error}"
        plan = make_plan(question, tables_for_ai(), problem)
        try:
            result = run_query(plan.sql)
        except QueryError as second_error:
            print(f"Query failed twice: {second_error}")
            raise AIError(
                "I could not read this from the database. Try other words."
            ) from second_error
    return answer_from_result(question, result)


def answer_from_result(question: str, result: dict) -> dict:
    text = f"Query: {result['sql']}\nResult:\n{table_as_text(result)}"
    answer = write_answer(question, [("company database", text)])
    return build_reply(answer, [{"type": "database", "source_hash": hash_result(result), **result}])


def build_reply(result: ModelAnswer, sources: list[dict]) -> dict:
    # Keep only real source numbers. An answer without a source is not shown.
    numbers = sorted({n for n in result.source_numbers if 1 <= n <= len(sources)})
    if not result.found or not numbers:
        return not_found()
    return {
        "found": True,
        "kind": "company",
        "answer": result.answer,
        "sources": [sources[n - 1] for n in numbers],
    }


def not_found() -> dict:
    return {"found": False, "kind": "company", "answer": NOT_FOUND, "sources": []}
