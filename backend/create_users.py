"""Create the two sample users. Run: python create_users.py

You choose the passwords. Only a hash is saved, never the real password.
Run it again to change a password.
"""
from getpass import getpass

from auth import hash_password
from db import create_tables, get_connection

USERS = [
    ("Harish Gouru", "harish.gouru@gmail.com", "employee"),
    ("Hari Admin", "harish.official@gmail.com", "admin"),
]


def ask_password(name: str, role: str) -> str:
    while True:
        password = getpass(f"Choose a password for {name} ({role}): ")
        if len(password) < 8:
            print("Use at least 8 characters.")
        elif password != getpass("Type it again: "):
            print("The passwords do not match. Try again.")
        else:
            return password


def main():
    create_tables()
    for name, email, role in USERS:
        password_hash = hash_password(ask_password(name, role))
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
