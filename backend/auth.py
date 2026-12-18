import os
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.rows import dict_row
from pwdlib import PasswordHash

from db import get_connection

JWT_SECRET = os.environ["JWT_SECRET"]
ALGORITHM = "HS256"
LOGIN_HOURS = 8

password_hasher = PasswordHash.recommended()
bearer = HTTPBearer(auto_error=False)

# Used when the email is unknown, so both cases take about the same time.
FAKE_HASH = password_hasher.hash("not-a-real-password")


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def check_login(email: str, password: str) -> dict | None:
    with get_connection() as conn:
        user = conn.cursor(row_factory=dict_row).execute(
            "SELECT id, password_hash FROM users WHERE email = %s",
            (email.strip().lower(),),
        ).fetchone()
    saved_hash = user["password_hash"] if user else FAKE_HASH
    password_ok = password_hasher.verify(password, saved_hash)
    return user if user and password_ok else None


def create_token(user_id: int) -> str:
    expires = datetime.now(timezone.utc) + timedelta(hours=LOGIN_HOURS)
    return jwt.encode({"sub": str(user_id), "exp": expires}, JWT_SECRET, ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> dict:
    """Authentication: who is this user?"""
    error = HTTPException(status_code=401, detail="Please log in.")
    if credentials is None:
        raise error
    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        raise error
    # Read the role from the database, so a role change works at once.
    with get_connection() as conn:
        user = conn.cursor(row_factory=dict_row).execute(
            "SELECT id, name, email, role, is_demo FROM users WHERE id = %s",
            (user_id,),
        ).fetchone()
    if user is None:
        raise error
    return user


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    """Authorization: is this user allowed to do this?"""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Only admins can do this.")
    return user


DEMO_NO_CHANGES = (
    "This is a shared demo account, so changes are turned off. "
    "You can still open every page and ask questions."
)


def require_admin_change(user: dict = Depends(require_admin)) -> dict:
    """An admin who may change things. The shared demo admin may only look."""
    if user["is_demo"]:
        raise HTTPException(status_code=403, detail=DEMO_NO_CHANGES)
    return user
