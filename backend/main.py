import os
from contextlib import asynccontextmanager
from pathlib import PurePosixPath
from typing import Literal

import psycopg
from fastapi import BackgroundTasks, Depends, FastAPI, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from psycopg.rows import dict_row
from pydantic import BaseModel, Field

import chats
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
from limits import LimitReached, limit_checks, limit_login, limit_questions, limit_uploads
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


# In production, the API pages at /docs are turned off.
PRODUCTION = os.environ.get("APP_ENV") == "production"

app = FastAPI(
    title="Hashing.AI",
    lifespan=lifespan,
    docs_url=None if PRODUCTION else "/docs",
    redoc_url=None,
    openapi_url=None if PRODUCTION else "/openapi.json",
)


@app.exception_handler(LimitReached)
def limit_reached(request: Request, error: LimitReached):
    # 429 means "Too Many Requests".
    return JSONResponse(status_code=429, content={"detail": str(error)})


MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB


class LoginRequest(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)


class AccessRequest(BaseModel):
    access_role: Literal["employee", "admin"]


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    chat_id: int | None = None
    # auto: the AI chooses. company: only company data. general: never company data.
    mode: Literal["auto", "company", "general"] = "auto"


class TitleRequest(BaseModel):
    title: str = Field(min_length=1, max_length=100)


class FeedbackRequest(BaseModel):
    value: Literal[-1, 0, 1]


@app.get("/health")
def health():
    try:
        with get_connection() as conn:
            conn.execute("SELECT 1")
        database = "ok"
    except psycopg.Error as error:
        # Shows the reason in the server logs. The message has no password.
        print(f"Health check: database error: {error}", flush=True)
        database = "error"
    return {"status": "ok", "database": database}


@app.post("/login")
def login(data: LoginRequest):
    limit_login(data.email)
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
    limit_uploads(admin["id"])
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
    limit_uploads(admin["id"])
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


@app.get("/chats")
def get_chats(search: str = "", user: dict = Depends(get_current_user)):
    return chats.list_chats(user["id"], search)


@app.post("/chats/ask")
def ask(data: AskRequest, user: dict = Depends(get_current_user)):
    history = []
    if data.chat_id is not None:
        if chats.find_chat(data.chat_id, user["id"]) is None:
            raise HTTPException(status_code=404, detail="This chat does not exist.")
        history = chats.get_history(data.chat_id)
    # Count the question before the AI is called, so failed tries count too.
    limit_questions(user["id"])
    try:
        reply = answer_question(
            data.question, user["role"], history, data.mode, user["id"]
        )
    except AIError as error:
        raise HTTPException(status_code=503, detail=str(error))
    answer_id = None
    # Only company answers have sources that can change, so only they are saved.
    if reply["found"] and reply["kind"] == "company":
        answer_id = save_answer(user["id"], reply["question"], reply)
    # A new chat is made only after the first answer works.
    chat_id = data.chat_id or chats.create_chat(user["id"], data.question)
    chats.add_message(chat_id, data.question, reply, answer_id)
    return {"chat_id": chat_id}


@app.get("/chats/{chat_id}")
def get_chat(chat_id: int, user: dict = Depends(get_current_user)):
    chat = chats.find_chat(chat_id, user["id"])
    if chat is None:
        raise HTTPException(status_code=404, detail="This chat does not exist.")
    return {**chat, "messages": chats.get_messages(chat_id, user["role"])}


@app.patch("/chats/{chat_id}")
def rename_chat(chat_id: int, data: TitleRequest, user: dict = Depends(get_current_user)):
    if not chats.rename_chat(chat_id, user["id"], data.title):
        raise HTTPException(status_code=404, detail="This chat does not exist.")
    return {"status": "ok"}


@app.delete("/chats/{chat_id}")
def delete_chat(chat_id: int, user: dict = Depends(get_current_user)):
    if not chats.delete_chat(chat_id, user["id"]):
        raise HTTPException(status_code=404, detail="This chat does not exist.")
    return {"status": "ok"}


@app.post("/chats/{chat_id}/share")
def share_chat(chat_id: int, user: dict = Depends(get_current_user)):
    token = chats.share_chat(chat_id, user["id"])
    if token is None:
        raise HTTPException(status_code=404, detail="This chat does not exist.")
    return {"share_token": token}


@app.delete("/chats/{chat_id}/share")
def stop_sharing(chat_id: int, user: dict = Depends(get_current_user)):
    if not chats.stop_sharing(chat_id, user["id"]):
        raise HTTPException(status_code=404, detail="This chat does not exist.")
    return {"status": "ok"}


@app.get("/shared/{token}")
def get_shared_chat(token: str, user: dict = Depends(get_current_user)):
    """Any logged-in person with the link can read it, but not the hidden parts."""
    chat = chats.find_shared_chat(token)
    if chat is None:
        raise HTTPException(status_code=404, detail="This link does not work anymore.")
    messages = chats.get_messages(chat["id"], user["role"])
    for message in messages:
        message.update(feedback=None, answer_status=None)
    return {"title": chat["title"], "owner_name": chat["owner_name"], "messages": messages}


@app.put("/messages/{message_id}/feedback")
def message_feedback(
    message_id: int, data: FeedbackRequest, user: dict = Depends(get_current_user)
):
    if not chats.set_feedback(message_id, user["id"], data.value):
        raise HTTPException(status_code=404, detail="This message does not exist.")
    return {"status": "ok"}


@app.get("/answers")
def my_answers(user: dict = Depends(get_current_user)):
    return list_answers(user["id"])


@app.post("/answers/check")
def check_my_answers(user: dict = Depends(get_current_user)):
    limit_checks(user["id"])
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
