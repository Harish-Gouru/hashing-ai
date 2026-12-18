"""Create the two shared demo accounts. Run: python setup_demo.py

Visitors log in to them with one click on the login page, without a password.
The demo admin can open every admin page, but cannot change anything.
Run it again at any time. It does not change other users or data.
"""
import secrets

from auth import hash_password
from db import create_tables, get_connection

DEMO_USERS = [
    ("Demo Employee", "demo.employee@nila.example", "employee"),
    ("Demo Admin", "demo.admin@nila.example", "admin"),
]


def main():
    create_tables()
    with get_connection() as conn:
        for name, email, role in DEMO_USERS:
            # A random password that nobody knows: demo users log in with the button.
            conn.execute(
                """
                INSERT INTO users (name, email, password_hash, role, is_demo)
                VALUES (%s, %s, %s, %s, true)
                ON CONFLICT (email) DO UPDATE
                SET name = EXCLUDED.name, role = EXCLUDED.role, is_demo = true
                """,
                (name, email, hash_password(secrets.token_urlsafe(32)), role),
            )
            print(f"Ready: {name} ({role})")
    print("Demo accounts are ready. Use the buttons on the login page.")


if __name__ == "__main__":
    main()
