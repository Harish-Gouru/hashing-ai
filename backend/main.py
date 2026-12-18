from contextlib import asynccontextmanager
from pathlib import PurePosixPath
from typing import Literal

import psycopg
from fastapi import BackgroundTasks, Depends, FastAPI, Form, HTTPException, UploadFile
from psycopg.rows import dict_row
from pydantic import BaseModel, Field

from ai import AIError
from auth import check_login, create_token, get_current_user, require_admin
from db import create_tables, get_connection
from documents import (
    DocumentError,
    delete_document,
    document_exists,
    get_document,
    list_documents,
    save_document,
    set_access,
)
from living_answers import (
    check_answers,
    count_changed,
    delete_answer,
    list_answers,
    mark_as_seen,
    save_answer,
    start_checker,
)
from questions import answer_question


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    start_checker()
    yield


app = FastAPI(title="Hashing.AI", lifespan=lifespan)


MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB


class LoginRequest(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


class AccessRequest(BaseModel):
    access_role: Literal["employee", "admin"]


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
    return {**user, "changed_answers": count_changed(user["id"])}


@app.get("/admin/users")
def list_users(admin: dict = Depends(require_admin)):
    with get_connection() as conn:
        return conn.cursor(row_factory=dict_row).execute(
            "SELECT id, name, email, role FROM users ORDER BY id"
        ).fetchall()


@app.get("/admin/documents")
def get_documents(admin: dict = Depends(require_admin)):
    return list_documents()


@app.post("/admin/documents")
def upload_document(
    file: UploadFile,
    background: BackgroundTasks,
    access_role: Literal["employee", "admin"] = Form(),
    admin: dict = Depends(require_admin),
):
    file_name, data = read_upload(file)
    if document_exists(file_name):
        raise HTTPException(
            status_code=409,
            detail=f"{file_name} already exists. Use the upload icon next to it "
            "to add a new version.",
        )
    result = save_pdf(file_name, data, access_role)
    # After the reply is sent, check the answers that used this file.
    background.add_task(check_answers, file_name=file_name)
    return {"file_name": file_name, "result": result}


@app.patch("/admin/documents/{document_id}")
def change_access(
    document_id: int,
    data: AccessRequest,
    background: BackgroundTasks,
    admin: dict = Depends(require_admin),
):
    file_name = set_access(document_id, data.access_role)
    if file_name is None:
        raise HTTPException(status_code=404, detail="This document does not exist.")
    background.add_task(check_answers, file_name=file_name)
    return {"file_name": file_name, "access_role": data.access_role}


@app.put("/admin/documents/{document_id}/file")
def replace_document(
    document_id: int,
    file: UploadFile,
    background: BackgroundTasks,
    admin: dict = Depends(require_admin),
):
    document = get_document(document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="This document does not exist.")
    _, data = read_upload(file)
    # Keep the old name, so answers that used this file stay connected.
    result = save_pdf(document["file_name"], data, document["access_role"])
    background.add_task(check_answers, file_name=document["file_name"])
    return {"file_name": document["file_name"], "result": result}


@app.delete("/admin/documents/{document_id}")
def remove_document(
    document_id: int,
    background: BackgroundTasks,
    admin: dict = Depends(require_admin),
):
    file_name = delete_document(document_id)
    if file_name is None:
        raise HTTPException(status_code=404, detail="This document does not exist.")
    background.add_task(check_answers, file_name=file_name)
    return {"file_name": file_name}


def read_upload(file: UploadFile) -> tuple[str, bytes]:
    file_name = PurePosixPath((file.filename or "").replace("\\", "/")).name
    if not file_name.lower().endswith(".pdf") or len(file_name) > 150:
        raise HTTPException(status_code=400, detail="Please choose a PDF file.")
    data = file.file.read(MAX_FILE_SIZE + 1)
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(status_code=400, detail="The file is bigger than 5 MB.")
    return file_name, data


def save_pdf(file_name: str, data: bytes, access_role: str) -> str:
    try:
        return save_document(file_name, data, access_role)
    except DocumentError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except AIError as error:
        raise HTTPException(status_code=503, detail=str(error))


@app.post("/ask")
def ask(data: AskRequest, user: dict = Depends(get_current_user)):
    try:
        reply = answer_question(data.question, user["role"])
    except AIError as error:
        raise HTTPException(status_code=503, detail=str(error))
    if reply["found"]:
        save_answer(user["id"], data.question, reply)
    return reply


@app.get("/answers")
def my_answers(user: dict = Depends(get_current_user)):
    return list_answers(user["id"])


@app.post("/answers/check")
def check_my_answers(user: dict = Depends(get_current_user)):
    check_answers(user_id=user["id"])
    return {"status": "ok"}


@app.post("/answers/{answer_id}/seen")
def answer_seen(answer_id: int, user: dict = Depends(get_current_user)):
    mark_as_seen(user["id"], answer_id)
    return {"status": "ok"}


@app.delete("/answers/{answer_id}")
def remove_answer(answer_id: int, user: dict = Depends(get_current_user)):
    delete_answer(user["id"], answer_id)
    return {"status": "ok"}
