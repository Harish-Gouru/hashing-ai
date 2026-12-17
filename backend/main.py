from contextlib import asynccontextmanager

import psycopg
from fastapi import Depends, FastAPI, HTTPException
from psycopg.rows import dict_row
from pydantic import BaseModel, Field

from auth import check_login, create_token, get_current_user, require_admin
from db import create_tables, get_connection


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    yield


app = FastAPI(title="Hashing.AI", lifespan=lifespan)


class LoginRequest(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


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
