"""Answer one question: choose the place, find the facts, write the answer."""
from ai import AIError, ModelAnswer, make_plan, rewrite_question, write_answer
from company_data import (
    TABLES_FOR_AI,
    QueryError,
    hash_result,
    run_query,
    table_as_text,
)
from documents import search_documents

NOT_FOUND = "I could not find this in the data you can access."


def answer_question(
    question: str, role: str, history: list[tuple[str, str]] | None = None
) -> dict:
    """history holds earlier questions and answers of the same chat."""
    if history:
        question = rewrite_question(question, history)
    plan = make_plan(question, TABLES_FOR_AI)
    if plan.place == "database":
        reply = answer_from_database(question, plan.sql)
    else:
        reply = answer_from_documents(question, role)
    # The full question is saved, so Living Answers can check it again later.
    return {**reply, "question": question}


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
        plan = make_plan(question, TABLES_FOR_AI, problem)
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
        "answer": result.answer,
        "sources": [sources[n - 1] for n in numbers],
    }


def not_found() -> dict:
    return {"found": False, "answer": NOT_FOUND, "sources": []}
