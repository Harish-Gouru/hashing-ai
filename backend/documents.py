"""Read PDFs, save them in small pieces, and search them."""
import hashlib
from pathlib import Path

from psycopg.rows import dict_row
from pypdf import PdfReader

from ai import embed_documents, embed_question
from db import get_connection

CHUNK_SIZE = 800  # characters

# Which documents can each role read?
ALLOWED_DOCUMENTS = {"employee": ["employee"], "admin": ["employee", "admin"]}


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


def read_pdf(path: Path) -> list[dict]:
    chunks = []
    for page_number, page in enumerate(PdfReader(path).pages, start=1):
        for content in split_text(page.extract_text()):
            chunks.append(
                {
                    "page_number": page_number,
                    "content": content,
                    "content_hash": make_hash(content),
                }
            )
    return chunks


def save_document(path: Path, access_role: str) -> str:
    """Save one PDF. Returns what happened: 'new', 'updated' or 'no change'."""
    chunks = read_pdf(path)
    if not chunks:
        raise ValueError(f"No text was found in {path.name}.")

    with get_connection() as conn:
        old = conn.execute(
            "SELECT id FROM documents WHERE file_name = %s", (path.name,)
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

    embeddings = embed_documents(path.stem, [c["content"] for c in chunks])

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
                (path.name, access_role),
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
    """Find the closest pieces, only in documents this role can read."""
    embedding = str(embed_question(question))
    with get_connection() as conn:
        return conn.cursor(row_factory=dict_row).execute(
            """
            SELECT chunks.id, documents.file_name, chunks.page_number, chunks.content
            FROM chunks
            JOIN documents ON documents.id = chunks.document_id
            WHERE documents.access_role = ANY(%s)
            ORDER BY chunks.embedding <=> %s::vector
            LIMIT %s
            """,
            (ALLOWED_DOCUMENTS[role], embedding, limit),
        ).fetchall()
