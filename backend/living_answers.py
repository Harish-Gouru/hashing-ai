"""Living Answers: save answers, and check them again when a source changes.

1. Every answer is saved with the hash (fingerprint) of each source.
2. Same hash: the answer is still true. No AI call is needed.
3. Different hash: answer the question again and compare the meaning.
4. If the meaning is different, tell the user.
"""
import os
import re
import threading
import time

from psycopg.rows import dict_row

from ai import AIError, has_same_meaning
from company_data import QueryError, hash_result, run_query
from db import get_connection
from documents import ALLOWED_DOCUMENTS
from questions import answer_from_documents, answer_from_result
from tracing import trace

CHECK_SECONDS = int(os.environ.get("CHECK_SECONDS") or 300)
LOCK_NUMBER = 20261218  # only one check runs at a time


class CannotCheck(Exception):
    """The answer cannot be checked, with a reason the user can read.

    state is set when trying again is useless until a source changes again.
    """

    def __init__(self, reason: str, state: str | None = None):
        super().__init__(reason)
        self.state = state


# ---------- Save and read ----------


def save_answer(user_id: int, question: str, reply: dict) -> int:
    question = " ".join(question.split())
    with get_connection() as conn:
        # The same question again replaces the old answer.
        conn.execute(
            "DELETE FROM answers WHERE user_id = %s AND lower(question) = lower(%s)",
            (user_id, question),
        )
        answer_id = conn.execute(
            """
            INSERT INTO answers (user_id, question, answer)
            VALUES (%s, %s, %s) RETURNING id
            """,
            (user_id, question, reply["answer"]),
        ).fetchone()[0]
        save_sources(conn, answer_id, reply["sources"])
    return answer_id


def save_sources(conn, answer_id: int, sources: list[dict]) -> None:
    conn.execute("DELETE FROM answer_sources WHERE answer_id = %s", (answer_id,))
    for source in sources:
        is_document = source["type"] == "document"
        conn.execute(
            """
            INSERT INTO answer_sources
                (answer_id, source_type, source_hash, sql_query,
                 document_id, chunk_id, file_name, page_number)
            VALUES (%s, %s, %s, %s,
                -- The file can change while the AI is writing the answer.
                (SELECT id FROM documents WHERE id = %s),
                (SELECT id FROM chunks WHERE id = %s), %s, %s)
            """,
            (
                answer_id,
                "document" if is_document else "sql",
                source["source_hash"],
                None if is_document else source["sql"],
                source.get("document_id"),
                source.get("chunk_id"),
                source.get("file_name"),
                source.get("page_number"),
            ),
        )


def list_answers(user_id: int) -> list[dict]:
    with get_connection() as conn:
        cursor = conn.cursor(row_factory=dict_row)
        answers = cursor.execute(
            """
            SELECT answers.id, question, answer, status, last_checked_at,
                   note.old_answer, note.reason
            FROM answers
            LEFT JOIN LATERAL (
                SELECT old_answer, reason FROM notifications
                WHERE answer_id = answers.id AND NOT is_read
                  AND (new_answer IS NOT NULL) = (status = 'changed')
                ORDER BY id DESC LIMIT 1
            ) AS note ON status <> 'still_true'
            WHERE user_id = %s
            ORDER BY (status = 'changed') DESC, answers.id DESC
            LIMIT 100
            """,
            (user_id,),
        ).fetchall()
        sources = cursor.execute(
            """
            SELECT answer_id, source_type, file_name, page_number
            FROM answer_sources
            JOIN answers ON answers.id = answer_id
            WHERE user_id = %s ORDER BY answer_sources.id
            """,
            (user_id,),
        ).fetchall()
    for answer in answers:
        answer["sources"] = [
            f"{s['file_name']}, page {s['page_number']}"
            if s["source_type"] == "document"
            else "company database"
            for s in sources
            if s["answer_id"] == answer["id"]
        ]
    return answers


def count_changed(user_id: int) -> int:
    with get_connection() as conn:
        return conn.execute(
            "SELECT count(*) FROM answers WHERE user_id = %s AND status = 'changed'",
            (user_id,),
        ).fetchone()[0]


def mark_as_seen(user_id: int, answer_id: int) -> None:
    with get_connection() as conn:
        seen = conn.execute(
            """
            UPDATE answers SET status = 'still_true'
            WHERE id = %s AND user_id = %s AND status = 'changed' RETURNING id
            """,
            (answer_id, user_id),
        ).fetchone()
        if seen:
            close_notifications(conn, answer_id)


def delete_answer(user_id: int, answer_id: int) -> None:
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM answers WHERE id = %s AND user_id = %s", (answer_id, user_id)
        )


# ---------- Check ----------


def check_answers(user_id: int | None = None, file_name: str | None = None) -> None:
    """Check all answers, or only those of one user or one file."""
    with get_connection() as lock:
        lock.execute("SELECT pg_advisory_xact_lock(%s)", (LOCK_NUMBER,))
        with get_connection() as conn:
            answers = conn.cursor(row_factory=dict_row).execute(
                """
                SELECT answers.id, question, answer, status, failed_state, users.role
                FROM answers JOIN users ON users.id = user_id
                WHERE (%(user)s::int IS NULL OR user_id = %(user)s)
                  AND (%(file)s::text IS NULL OR answers.id IN (
                      SELECT answer_id FROM answer_sources
                      WHERE file_name = %(file)s))
                ORDER BY answers.id
                """,
                {"user": user_id, "file": file_name},
            ).fetchall()
        for answer in answers:
            try:
                with trace("check"):
                    check_one(answer)
            except CannotCheck as problem:
                save_cannot_check(answer, str(problem), problem.state)


def check_one(answer: dict) -> None:
    with get_connection() as conn:
        sources = conn.cursor(row_factory=dict_row).execute(
            "SELECT * FROM answer_sources WHERE answer_id = %s ORDER BY id",
            (answer["id"],),
        ).fetchall()

    # Step 1: compare the hashes. This does not use the AI.
    changes, state, new_result = [], "", None
    for source in sources:
        if source["source_type"] == "document":
            change = find_document_change(source, answer["role"])
            state += f"{source['file_name']}:{change};"
        else:
            change, new_result = find_database_change(source)
            state += f"sql:{hash_result(new_result)};"
        if change and change not in changes:
            changes.append(change)
    if not changes:
        save_still_true(answer)
        return
    if answer["status"] == "cannot_check" and answer["failed_state"] == state:
        return  # Nothing is new since the last try.

    # Step 2: something changed, so answer the question again.
    reason = " ".join(changes)
    try:
        if new_result:
            reply = answer_from_result(answer["question"], new_result)
        else:
            reply = answer_from_documents(answer["question"], answer["role"])
        if not reply["found"]:
            raise CannotCheck(f"{reason} The answer is not there anymore.", state)
        # Step 3: is the meaning different, or only the words?
        if is_same_answer(answer["question"], answer["answer"], reply["answer"]):
            save_still_true(answer, reply["sources"])
            return
        # Step 4: did an unseen change go back to the answer the user knows?
        known = first_unseen_answer(answer["id"])
        if known and is_same_answer(answer["question"], known, reply["answer"]):
            save_back_to_known(answer, reply)
            return
    except AIError as error:
        raise CannotCheck(
            f"{reason} The AI could not check it yet. The app will try again."
        ) from error
    save_changed(answer, reply, reason)


def first_unseen_answer(answer_id: int) -> str | None:
    """The answer the user saw before the changes they have not seen yet."""
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT old_answer FROM notifications
            WHERE answer_id = %s AND NOT is_read AND new_answer IS NOT NULL
            ORDER BY id LIMIT 1
            """,
            (answer_id,),
        ).fetchone()
    return row[0] if row else None


def find_document_change(source: dict, role: str) -> str:
    """Return an empty text if this piece of the document is still the same."""
    # Find the file by name, so it still works if it was deleted and added again.
    with get_connection() as conn:
        document = conn.execute(
            "SELECT id, access_role, version FROM documents WHERE file_name = %s",
            (source["file_name"],),
        ).fetchone()
        if document is None:
            raise CannotCheck(f"{source['file_name']} was deleted.")
        if document[1] not in ALLOWED_DOCUMENTS[role]:
            raise CannotCheck(f"You cannot open {source['file_name']} anymore.")
        same_piece = conn.execute(
            "SELECT 1 FROM chunks WHERE document_id = %s AND content_hash = %s",
            (document[0], source["source_hash"]),
        ).fetchone()
    if same_piece:
        return ""
    return f"{source['file_name']} was updated to version {document[2]}."


def find_database_change(source: dict) -> tuple[str, dict]:
    try:
        result = run_query(source["sql_query"])
    except QueryError as error:
        raise CannotCheck("The company database could not be read.") from error
    if hash_result(result) == source["source_hash"]:
        return "", result
    return "The company database has new data.", result


def is_same_answer(question: str, old: str, new: str) -> bool:
    """Compare numbers with normal code. Use the AI only for the meaning."""
    if old.strip().lower() == new.strip().lower():
        return True
    old_numbers, new_numbers = find_numbers(old), find_numbers(new)
    if not (old_numbers <= new_numbers or new_numbers <= old_numbers):
        return False
    return has_same_meaning(question, old, new)


def find_numbers(text: str) -> set[float]:
    return {
        float(number.replace(",", ""))
        for number in re.findall(r"\d[\d,]*(?:\.\d+)?", text)
    }


# ---------- Save the result of a check ----------


def close_notifications(conn, answer_id: int) -> None:
    conn.execute(
        "UPDATE notifications SET is_read = TRUE WHERE answer_id = %s", (answer_id,)
    )


def lock_answer(conn, answer: dict) -> bool:
    """False if the user removed this answer during the check."""
    return bool(
        conn.execute(
            "SELECT 1 FROM answers WHERE id = %s FOR UPDATE", (answer["id"],)
        ).fetchone()
    )


def save_still_true(answer: dict, new_sources: list[dict] | None = None) -> None:
    with get_connection() as conn:
        if not lock_answer(conn, answer):
            return
        conn.execute(
            """
            UPDATE notifications SET is_read = TRUE
            WHERE answer_id = %s AND new_answer IS NULL
            """,
            (answer["id"],),
        )
        # A change that the user has not seen yet must stay visible.
        conn.execute(
            """
            UPDATE answers
            SET last_checked_at = now(), failed_state = NULL,
                status = CASE WHEN EXISTS (
                    SELECT 1 FROM notifications
                    WHERE answer_id = answers.id AND NOT is_read
                ) THEN 'changed' ELSE 'still_true' END
            WHERE id = %s
            """,
            (answer["id"],),
        )
        if new_sources:
            save_sources(conn, answer["id"], new_sources)


def save_back_to_known(answer: dict, reply: dict) -> None:
    """The source changed and then changed back. The user needs no message."""
    with get_connection() as conn:
        if not lock_answer(conn, answer):
            return
        close_notifications(conn, answer["id"])
        conn.execute(
            """
            UPDATE answers
            SET answer = %s, status = 'still_true', last_checked_at = now(),
                failed_state = NULL
            WHERE id = %s
            """,
            (reply["answer"], answer["id"]),
        )
        save_sources(conn, answer["id"], reply["sources"])


def save_changed(answer: dict, reply: dict, reason: str) -> None:
    with get_connection() as conn:
        if not lock_answer(conn, answer):
            return
        # If an older change was not seen, show the answer the user knows.
        unseen = conn.execute(
            """
            SELECT old_answer FROM notifications
            WHERE answer_id = %s AND NOT is_read AND new_answer IS NOT NULL
            ORDER BY id LIMIT 1
            """,
            (answer["id"],),
        ).fetchone()
        close_notifications(conn, answer["id"])
        conn.execute(
            """
            INSERT INTO notifications
                (user_id, answer_id, old_answer, new_answer, reason)
            SELECT user_id, id, %s, %s, %s FROM answers WHERE id = %s
            """,
            (
                unseen[0] if unseen else answer["answer"],
                reply["answer"],
                reason,
                answer["id"],
            ),
        )
        conn.execute(
            """
            UPDATE answers
            SET answer = %s, status = 'changed', last_checked_at = now(),
                failed_state = NULL
            WHERE id = %s
            """,
            (reply["answer"], answer["id"]),
        )
        save_sources(conn, answer["id"], reply["sources"])


def save_cannot_check(answer: dict, reason: str, state: str | None) -> None:
    with get_connection() as conn:
        if not lock_answer(conn, answer):
            return
        # Keep only the newest reason. Do not hide a change the user has not seen.
        conn.execute(
            "DELETE FROM notifications WHERE answer_id = %s AND new_answer IS NULL",
            (answer["id"],),
        )
        conn.execute(
            """
            INSERT INTO notifications (user_id, answer_id, old_answer, reason)
            SELECT user_id, id, answer, %s FROM answers WHERE id = %s
            """,
            (reason, answer["id"]),
        )
        conn.execute(
            "UPDATE answers SET status = 'cannot_check', failed_state = %s WHERE id = %s",
            (state, answer["id"]),
        )


# ---------- Run in the background ----------


def start_checker() -> None:
    """Check all answers again and again while the app is running."""

    def run():
        while True:
            time.sleep(CHECK_SECONDS)
            try:
                check_answers()
            except Exception as error:  # one problem must not stop the checker
                print(f"Answer check failed: {error}")

    threading.Thread(target=run, daemon=True).start()
