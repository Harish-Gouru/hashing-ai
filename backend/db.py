import os
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict

DATABASE_URL = os.environ["DATABASE_URL"]
# This login can only read the company tables. AI-written SQL uses this one.
COMPANY_DATABASE_URL = os.environ["COMPANY_DATABASE_URL"]


def get_connection():
    return psycopg.connect(DATABASE_URL, connect_timeout=15)


def get_company_connection():
    conn = psycopg.connect(
        COMPANY_DATABASE_URL,
        connect_timeout=15,
        options="-c statement_timeout=5000 -c search_path=company",
    )
    conn.read_only = True
    return conn


def create_tables():
    schema = Path(__file__).with_name("schema.sql").read_text(encoding="utf-8")
    with get_connection() as conn:
        conn.execute(schema)
    setup_company_reader()


def setup_company_reader():
    """Create the read-only login and let it read only the company tables."""
    login = conninfo_to_dict(COMPANY_DATABASE_URL)
    role = sql.Identifier(login["user"])
    with get_connection() as conn:
        exists = conn.execute(
            "SELECT 1 FROM pg_roles WHERE rolname = %s", (login["user"],)
        ).fetchone()
        if not exists:
            conn.execute(sql.SQL("CREATE ROLE {} LOGIN").format(role))
        conn.execute(
            sql.SQL("ALTER ROLE {} PASSWORD {}").format(
                role, sql.Literal(login["password"])
            )
        )
        conn.execute("CREATE SCHEMA IF NOT EXISTS company")
        conn.execute(sql.SQL("GRANT USAGE ON SCHEMA company TO {}").format(role))
        conn.execute(
            sql.SQL("GRANT SELECT ON ALL TABLES IN SCHEMA company TO {}").format(role)
        )
