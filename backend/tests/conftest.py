"""Shared setup for the tests.

The tests never call Gemini: every AI step is replaced by a small fake.
Database tests need TEST_DATABASE_URL. They delete all data in that database,
so its name must contain "test".
"""
import os
import sys
from pathlib import Path
from urllib.parse import urlparse

import pytest

# Settings must be set before the app code is imported.
TEST_DB = os.environ.get("TEST_DATABASE_URL", "")
os.environ["DATABASE_URL"] = TEST_DB or "postgresql://unused@localhost/unused"
os.environ["COMPANY_DATABASE_URL"] = (
    os.environ.get("TEST_COMPANY_DATABASE_URL")
    or "postgresql://company_reader:test-reader-pass@localhost/unused"
)
os.environ["JWT_SECRET"] = "tests-only-secret-that-is-long-enough-0123456789"
os.environ["GEMINI_API_KEY"] = "fake-key-tests-never-call-gemini"
os.environ["CHECK_SECONDS"] = "100000"  # no background checks while testing
os.environ["GEMINI_BACKUP_MODEL"] = "backup-model"
os.environ.pop("APP_ENV", None)
os.environ.pop("RERANK", None)
sys.path.insert(0, str(Path(__file__).parent.parent))

from ai import ModelAnswer, Plan, TextAnswer  # noqa: E402

PASSWORD = "Test-pass-123"


@pytest.fixture(scope="session")
def database():
    """Make an empty test database with the sample company data."""
    if not TEST_DB:
        pytest.skip("Set TEST_DATABASE_URL to run the database tests.")
    name = urlparse(TEST_DB).path.lstrip("/")
    if "test" not in name:
        pytest.exit(
            f"Refusing to run: the database '{name}' does not have 'test' in its name. "
            "The tests delete all data in it."
        )
    import seed
    from db import create_tables, get_connection

    with get_connection() as conn:
        conn.execute("DROP SCHEMA IF EXISTS company CASCADE")
        conn.execute("DROP SCHEMA IF EXISTS public CASCADE")
        conn.execute("CREATE SCHEMA public")
    create_tables()
    seed.main()
    return TEST_DB


@pytest.fixture(scope="session")
def client(database):
    from fastapi.testclient import TestClient

    from main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def clear_limits(request):
    """Every test starts with no rate-limit history."""
    if "database" in request.fixturenames or "client" in request.fixturenames:
        from db import get_connection

        with get_connection() as conn:
            conn.execute("DELETE FROM rate_events")
    yield


@pytest.fixture(scope="session")
def users(database):
    """Make one user of each kind, and return a login token for each."""
    import setup_demo
    from auth import create_token, hash_password
    from db import get_connection

    setup_demo.main()
    tokens = {}
    with get_connection() as conn:
        for role in ["guest", "employee", "admin"]:
            user_id = conn.execute(
                """
                INSERT INTO users (name, email, password_hash, role)
                VALUES (%s, %s, %s, %s) RETURNING id
                """,
                (f"Test {role}", f"{role}@test.example", hash_password(PASSWORD), role),
            ).fetchone()[0]
            tokens[role] = create_token(user_id)
        demo_id = conn.execute(
            "SELECT id FROM users WHERE email = 'demo.admin@nila.example'"
        ).fetchone()[0]
        tokens["demo_admin"] = create_token(demo_id)
    return tokens


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


class FakeAI:
    """Replaces every AI step. Tests choose what the "AI" decides."""

    def __init__(self):
        self.place = "documents"
        self.sql = ""
        self.answer_text = None

    def make_plan(self, question, tables, problem=""):
        return Plan(place=self.place, sql=self.sql)

    def write_answer(self, question, sources):
        label, text = sources[0]
        answer = self.answer_text or f"From {label}: {text[:200]}"
        return ModelAnswer(found=True, answer=answer, source_numbers=[1])

    def write_general_answer(self, question):
        return TextAnswer(answer="A general answer without company data.")

    def write_web_answer(self, question):
        return TextAnswer(answer="A web answer.", sources=[("example", "https://example.com")])


@pytest.fixture
def fake_ai(monkeypatch):
    import documents
    import living_answers
    import questions

    fake = FakeAI()
    for name in ["make_plan", "write_answer", "write_general_answer", "write_web_answer"]:
        monkeypatch.setattr(questions, name, getattr(fake, name))
    monkeypatch.setattr(questions, "rewrite_question", lambda question, history: question)
    # Every question gets the same vector: tests that need search set their own.
    monkeypatch.setattr(documents, "embed_question", lambda question: [1.0] + [0.0] * 767)
    monkeypatch.setattr(living_answers, "has_same_meaning", lambda *args: False)
    return fake
