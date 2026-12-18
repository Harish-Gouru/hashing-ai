"""Chats and their messages, like Claude."""
import secrets

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from db import get_connection
from documents import ALLOWED_DOCUMENTS

HISTORY_SIZE = 3  # earlier questions used to understand a follow-up
TITLE_SIZE = 60

# Only these fields of a source are saved and shown.
SOURCE_FIELDS = {
    "document": ["type", "file_name", "page_number", "content"],
    "database": ["type", "sql", "columns", "rows", "more_rows"],
    "web": ["type", "title", "url"],
}


def clean_sources(sources: list[dict]) -> list[dict]:
    return [{key: s[key] for key in SOURCE_FIELDS[s["type"]]} for s in sources]


def make_title(question: str) -> str:
    title = " ".join(question.split())
    return title if len(title) <= TITLE_SIZE else title[: TITLE_SIZE - 3] + "..."


def find_chat(chat_id: int, user_id: int) -> dict | None:
    with get_connection() as conn:
        return conn.cursor(row_factory=dict_row).execute(
            "SELECT id, title, share_token FROM chats WHERE id = %s AND user_id = %s",
            (chat_id, user_id),
        ).fetchone()


def create_chat(user_id: int, first_question: str) -> int:
    with get_connection() as conn:
        return conn.execute(
            "INSERT INTO chats (user_id, title) VALUES (%s, %s) RETURNING id",
            (user_id, make_title(first_question)),
        ).fetchone()[0]


def get_history(chat_id: int) -> list[tuple[str, str]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT question, answer FROM messages WHERE chat_id = %s
            ORDER BY id DESC LIMIT %s
            """,
            (chat_id, HISTORY_SIZE),
        ).fetchall()
    return [(q, a) for q, a in reversed(rows)]


def add_message(chat_id: int, question: str, reply: dict, answer_id: int | None) -> int:
    with get_connection() as conn:
        conn.execute("UPDATE chats SET updated_at = now() WHERE id = %s", (chat_id,))
        return conn.execute(
            """
            INSERT INTO messages
                (chat_id, question, answer, found, kind, sources, answer_id)
            VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id
            """,
            (
                chat_id,
                question,
                reply["answer"],
                reply["found"],
                reply.get("kind", "company"),
                Jsonb(clean_sources(reply["sources"])),
                answer_id,
            ),
        ).fetchone()[0]


def list_chats(user_id: int, search: str = "") -> list[dict]:
    words = search.strip()[:100]
    pattern = "%" + words.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    with get_connection() as conn:
        return conn.cursor(row_factory=dict_row).execute(
            """
            SELECT chats.id, chats.title, chats.updated_at,
                   CASE WHEN %(words)s <> '' THEN (
                       SELECT question FROM messages
                       WHERE chat_id = chats.id
                         AND (question ILIKE %(p)s OR answer ILIKE %(p)s)
                       ORDER BY id LIMIT 1
                   ) END AS match
            FROM chats
            WHERE user_id = %(user)s
              AND (%(words)s = '' OR title ILIKE %(p)s OR EXISTS (
                  SELECT 1 FROM messages
                  WHERE chat_id = chats.id
                    AND (question ILIKE %(p)s OR answer ILIKE %(p)s)))
            ORDER BY updated_at DESC
            LIMIT 50
            """,
            {"user": user_id, "words": words, "p": pattern},
        ).fetchall()


def get_messages(chat_id: int, viewer_role: str) -> list[dict]:
    """Hide answers whose source file the viewer cannot open now."""
    with get_connection() as conn:
        cursor = conn.cursor(row_factory=dict_row)
        messages = cursor.execute(
            """
            SELECT messages.id, messages.question, messages.answer, messages.found,
                   messages.kind, messages.sources, messages.feedback, answers.status AS answer_status
            FROM messages
            LEFT JOIN answers ON answers.id = messages.answer_id
            WHERE chat_id = %s ORDER BY messages.id
            """,
            (chat_id,),
        ).fetchall()
        open_files = {
            row["file_name"]
            for row in cursor.execute(
                "SELECT file_name FROM documents WHERE access_role = ANY(%s)",
                (ALLOWED_DOCUMENTS[viewer_role],),
            ).fetchall()
        }
    for message in messages:
        message["hidden"] = (
            # Guests never see answers made from company data.
            (viewer_role == "guest" and message["kind"] == "company" and message["found"])
            or any(
                s["type"] == "document" and s["file_name"] not in open_files
                for s in message["sources"]
            )
        )
        if message["hidden"]:
            message.update(answer="", sources=[], answer_status=None)
    return messages


def rename_chat(chat_id: int, user_id: int, title: str) -> bool:
    with get_connection() as conn:
        return bool(
            conn.execute(
                "UPDATE chats SET title = %s WHERE id = %s AND user_id = %s RETURNING id",
                (make_title(title), chat_id, user_id),
            ).fetchone()
        )


def delete_chat(chat_id: int, user_id: int) -> bool:
    with get_connection() as conn:
        return bool(
            conn.execute(
                "DELETE FROM chats WHERE id = %s AND user_id = %s RETURNING id",
                (chat_id, user_id),
            ).fetchone()
        )


def share_chat(chat_id: int, user_id: int) -> str | None:
    """Make a secret link. Sharing twice gives the same link."""
    with get_connection() as conn:
        row = conn.execute(
            """
            UPDATE chats SET share_token = COALESCE(share_token, %s)
            WHERE id = %s AND user_id = %s RETURNING share_token
            """,
            (secrets.token_urlsafe(16), chat_id, user_id),
        ).fetchone()
    return row[0] if row else None


def stop_sharing(chat_id: int, user_id: int) -> bool:
    with get_connection() as conn:
        return bool(
            conn.execute(
                """
                UPDATE chats SET share_token = NULL
                WHERE id = %s AND user_id = %s RETURNING id
                """,
                (chat_id, user_id),
            ).fetchone()
        )


def find_shared_chat(token: str) -> dict | None:
    with get_connection() as conn:
        return conn.cursor(row_factory=dict_row).execute(
            """
            SELECT chats.id, chats.title, users.name AS owner_name
            FROM chats JOIN users ON users.id = chats.user_id
            WHERE share_token = %s
            """,
            (token,),
        ).fetchone()


def set_feedback(message_id: int, user_id: int, value: int) -> bool:
    with get_connection() as conn:
        return bool(
            conn.execute(
                """
                UPDATE messages SET feedback = %s
                WHERE id = %s AND chat_id IN (SELECT id FROM chats WHERE user_id = %s)
                RETURNING id
                """,
                (value or None, message_id, user_id),
            ).fetchone()
        )
