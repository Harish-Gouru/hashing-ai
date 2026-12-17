from contextlib import asynccontextmanager

import psycopg
from fastapi import Depends, FastAPI, HTTPException
from psycopg.rows import dict_row
from pydantic import BaseModel, Field

from ai import AIError, write_answer
from auth import check_login, create_token, get_current_user, require_admin
from db import create_tables, get_connection
from documents import search_documents


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    yield


app = FastAPI(title="Hashing.AI", lifespan=lifespan)


class LoginRequest(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)


@app.get("/health")
def health():
    try:
        with get_connection() as conn:
            conn.execute("SELECT 1")
        database = "ok"
    except psycopg.Error:
        database = "error"
    return {"status": "ok", "database": database}


@app.post("/login")
def login(data: LoginRequest):
    user = check_login(data.email, data.password)
    if user is None:
        raise HTTPException(status_code=401, detail="Wrong email or password.")
    return {"token": create_token(user["id"])}


@app.get("/me")
def me(user: dict = Depends(get_current_user)):
    return user


@app.get("/admin/users")
def list_users(admin: dict = Depends(require_admin)):
    with get_connection() as conn:
        return conn.cursor(row_factory=dict_row).execute(
            "SELECT id, name, email, role FROM users ORDER BY id"
        ).fetchall()


NOT_FOUND = "I could not find this in the documents you can access."


@app.post("/ask")
def ask(data: AskRequest, user: dict = Depends(get_current_user)):
    try:
        sources = search_documents(data.question, user["role"])
        if not sources:
            return {"found": False, "answer": NOT_FOUND, "sources": []}
        result = write_answer(data.question, sources)
    except AIError as error:
        raise HTTPException(status_code=503, detail=str(error))

    # Keep only real source numbers. An answer without a source is not shown.
    numbers = sorted({n for n in result.source_numbers if 1 <= n <= len(sources)})
    if not result.found or not numbers:
        return {"found": False, "answer": NOT_FOUND, "sources": []}
    return {
        "found": True,
        "answer": result.answer,
        "sources": [
            {
                "file_name": sources[n - 1]["file_name"],
                "page_number": sources[n - 1]["page_number"],
                "content": sources[n - 1]["content"],
            }
            for n in numbers
        ],
    }
