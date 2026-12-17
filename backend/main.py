from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI

from db import create_tables, get_connection


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    yield


app = FastAPI(lifespan=lifespan)


@app.get("/health")
def health():
    try:
        with get_connection() as conn:
            conn.execute("SELECT 1")
        database = "ok"
    except psycopg.Error:
        database = "error"
    return {"status": "ok", "database": database}