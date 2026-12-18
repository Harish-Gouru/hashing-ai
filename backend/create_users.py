"""Create a user or change a user's password. Run: python create_users.py

It asks for the name, email, role and password, so no real email is saved in
the code. Only a hash of the password is saved, never the password itself.
Run it again with the same email to change the password or the role.
"""
import re
from getpass import getpass

from auth import hash_password
from db import create_tables, get_connection

ROLES = ["guest", "employee", "admin"]


def ask(prompt: str, check, problem: str) -> str:
    while True:
        value = input(prompt).strip()
        if check(value):
            return value
        print(problem)


def ask_password(name: str) -> str:
    while True:
        password = getpass(f"Choose a password for {name}: ")
        if len(password) < 8:
            print("Use at least 8 characters.")
        elif password != getpass("Type it again: "):
            print("The passwords do not match. Try again.")
        else:
            return password


def main():
    create_tables()
    name = ask("Name: ", lambda v: 0 < len(v) <= 80, "Write a name (up to 80 characters).")
    email = ask(
        "Email: ",
        lambda v: re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v) is not None,
        "Write a valid email.",
    ).lower()
    role = ask(
        f"Role ({', '.join(ROLES)}): ",
        lambda v: v in ROLES,
        f"Write one of: {', '.join(ROLES)}.",
    )
    password_hash = hash_password(ask_password(name))
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (email) DO UPDATE
            SET name = EXCLUDED.name,
                password_hash = EXCLUDED.password_hash,
                role = EXCLUDED.role
            """,
            (name, email, password_hash, role),
        )
    print(f"Saved: {email} ({role})")


if __name__ == "__main__":
    main()
