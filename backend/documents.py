"""Read PDFs, save them in small pieces, and search them."""
import hashlib
from io import BytesIO

from psycopg.rows import dict_row
from pypdf import PdfReader
from pypdf.errors import PyPdfError

from ai import embed_documents, embed_question
from db import get_connection
from rerank import CANDIDATES, RERANK_ON, rerank

CHUNK_SIZE = 800  # characters
MAX_CHUNKS = 200  # one very big file must not use the full free AI limit
BATCH_SIZE = 50  # pieces sent to the AI in one request

# Which documents can each role read?
# Guests (people who registered themselves) cannot open any company document.
ALLOWED_DOCUMENTS = {"guest": [], "employee": ["employee"], "admin": ["employee", "admin"]}


class DocumentError(Exception):
    """A problem with a file, with a message that is safe to show."""


def make_hash(text: str) -> str:
    """The fingerprint of a text. Extra spaces do not change it."""
    return hashlib.sha256(" ".join(text.split()).encode("utf-8")).hexdigest()


def split_text(text: str) -> list[str]:
    """Join lines into pieces of about CHUNK_SIZE characters."""
    chunks, current = [], ""
    for line in text.splitlines():
        # Remove hidden characters that some PDFs contain.
        line = "".join(c for c in line if c.isprintable()).strip()
        if not line:
            continue
        if current and len(current) + len(line) > CHUNK_SIZE:
            chunks.append(current)
            current = ""
        current = f"{current}\n{line}" if current else line
    if current:
        chunks.append(current)
    return chunks


def read_pdf(data: bytes) -> list[dict]:
    chunks = []
    try:
        for page_number, page in enumerate(PdfReader(BytesIO(data)).pages, start=1):
            for content in split_text(page.extract_text()):
                chunks.append(
                    {
                        "page_number": page_number,
                        "content": content,
                        "content_hash": make_hash(content),
                    }
                )
                if len(chunks) > MAX_CHUNKS:
                    raise DocumentError("This PDF is too long. Use a shorter file.")
    except (PyPdfError, ValueError, KeyError, TypeError) as error:
        raise DocumentError("This PDF could not be read.") from error
    if not chunks:
        raise DocumentError("No text was found. Is this PDF a scanned image?")
    return chunks


def save_document(file_name: str, data: bytes, access_role: str) -> str:
    """Save one PDF. Returns what happened: 'new', 'updated' or 'no change'."""
    chunks = read_pdf(data)

    with get_connection() as conn:
        old = conn.execute(
            "SELECT id FROM documents WHERE file_name = %s", (file_name,)
        ).fetchone()
        if old:
            conn.execute(
                "UPDATE documents SET access_role = %s WHERE id = %s",
                (access_role, old[0]),
            )
            rows = conn.execute(
                "SELECT content_hash FROM chunks WHERE document_id = %s ORDER BY id",
                (old[0],),
            ).fetchall()
            if [row[0] for row in rows] == [c["content_hash"] for c in chunks]:
                return "no change"  # Same hashes, so no AI call is needed.

    title = file_name.rsplit(".", 1)[0]
    texts = [c["content"] for c in chunks]
    embeddings = []
    for start in range(0, len(texts), BATCH_SIZE):
        embeddings += embed_documents(title, texts[start : start + BATCH_SIZE])

    with get_connection() as conn:
        if old:
            document_id = old[0]
            conn.execute(
                "UPDATE documents SET version = version + 1 WHERE id = %s",
                (document_id,),
            )
            conn.execute("DELETE FROM chunks WHERE document_id = %s", (document_id,))
        else:
            document_id = conn.execute(
                "INSERT INTO documents (file_name, access_role) VALUES (%s, %s) RETURNING id",
                (file_name, access_role),
            ).fetchone()[0]
        for chunk, embedding in zip(chunks, embeddings, strict=True):
            conn.execute(
                """
                INSERT INTO chunks
                    (document_id, page_number, content, content_hash, embedding)
                VALUES (%s, %s, %s, %s, %s::vector)
                """,
                (
                    document_id,
                    chunk["page_number"],
                    chunk["content"],
                    chunk["content_hash"],
                    str(embedding),
                ),
            )
    return "updated" if old else "new"


def search_documents(question: str, role: str, limit: int = 4) -> list[dict]:
    """Find the closest pieces, only in documents this role can read.

    With the reranker on, more pieces are found first, and the reranker keeps
    the best ones.
    """
    embedding = str(embed_question(question))
    found = CANDIDATES if RERANK_ON else limit
    with get_connection() as conn:
        pieces = conn.cursor(row_factory=dict_row).execute(
            """
            SELECT chunks.id, chunks.document_id, documents.file_name,
                   chunks.page_number, chunks.content, chunks.content_hash
            FROM chunks
            JOIN documents ON documents.id = chunks.document_id
            WHERE documents.access_role = ANY(%s)
            ORDER BY chunks.embedding <=> %s::vector
            LIMIT %s
            """,
            (ALLOWED_DOCUMENTS[role], embedding, max(found, limit)),
        ).fetchall()
    return rerank(question, pieces, limit)


def list_documents() -> list[dict]:
    with get_connection() as conn:
        return conn.cursor(row_factory=dict_row).execute(
            """
            SELECT documents.id, file_name, version, access_role,
                   count(chunks.id) AS pieces
            FROM documents
            LEFT JOIN chunks ON chunks.document_id = documents.id
            GROUP BY documents.id
            ORDER BY file_name
            """
        ).fetchall()


def document_exists(file_name: str) -> bool:
    with get_connection() as conn:
        return bool(
            conn.execute(
                "SELECT 1 FROM documents WHERE file_name = %s", (file_name,)
            ).fetchone()
        )


def get_document(document_id: int) -> dict | None:
    with get_connection() as conn:
        return conn.cursor(row_factory=dict_row).execute(
            "SELECT id, file_name, access_role FROM documents WHERE id = %s",
            (document_id,),
        ).fetchone()


def set_access(document_id: int, access_role: str) -> str | None:
    """Change who can ask about a file. Returns the file name."""
    with get_connection() as conn:
        row = conn.execute(
            "UPDATE documents SET access_role = %s WHERE id = %s RETURNING file_name",
            (access_role, document_id),
        ).fetchone()
    return row[0] if row else None


def delete_document(document_id: int) -> str | None:
    """Delete a file and all its pieces. Returns the file name."""
    with get_connection() as conn:
        row = conn.execute(
            "DELETE FROM documents WHERE id = %s RETURNING file_name", (document_id,)
        ).fetchone()
    return row[0] if row else None
