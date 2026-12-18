"""How questions are answered: roles, guests, SQL safety and Living Answers."""
from db import get_connection
from tests.conftest import auth


def add_document(name: str, access_role: str, text: str, vector: list[float]) -> None:
    with get_connection() as conn:
        doc_id = conn.execute(
            "INSERT INTO documents (file_name, access_role) VALUES (%s, %s) RETURNING id",
            (name, access_role),
        ).fetchone()[0]
        conn.execute(
            """INSERT INTO chunks (document_id, page_number, content, content_hash, embedding)
               VALUES (%s, 1, %s, md5(%s), %s::vector)""",
            (doc_id, text, text, str(vector)),
        )


def test_employees_never_search_admin_only_documents(client, users, fake_ai):
    from documents import search_documents

    closest = [1.0] + [0.0] * 767
    far = [0.0, 1.0] + [0.0] * 766
    add_document("secret_salaries.pdf", "admin", "Engineering Manager earns a lot.", closest)
    add_document("leave_rules.pdf", "employee", "Annual leave is 18 days.", far)

    employee = [p["file_name"] for p in search_documents("salary", "employee")]
    admin = [p["file_name"] for p in search_documents("salary", "admin")]
    assert "secret_salaries.pdf" not in employee and "leave_rules.pdf" in employee
    assert admin[0] == "secret_salaries.pdf"
    assert search_documents("salary", "guest") == []


def test_guests_get_general_answers_even_in_company_mode(client, users, fake_ai):
    fake_ai.place = "documents"
    res = client.post(
        "/chats/ask",
        headers=auth(users["guest"]),
        json={"question": "How many leave days do I get?", "mode": "company"},
    )
    assert res.status_code == 200
    chat = client.get(f"/chats/{res.json()['chat_id']}", headers=auth(users["guest"])).json()
    message = chat["messages"][-1]
    assert message["kind"] == "general" and message["sources"] == []


def test_database_answers_use_read_only_sql(client, users, fake_ai):
    fake_ai.place = "database"
    fake_ai.sql = "SELECT count(*) AS active FROM company.projects WHERE status = 'active'"
    res = client.post(
        "/chats/ask",
        headers=auth(users["employee"]),
        json={"question": "How many projects are active?", "mode": "company"},
    )
    assert res.status_code == 200
    chat = client.get(f"/chats/{res.json()['chat_id']}", headers=auth(users["employee"])).json()
    source = chat["messages"][-1]["sources"][0]
    assert source["type"] == "database" and source["rows"] == [["5"]]  # cells are saved as text


def test_dangerous_sql_from_the_ai_never_runs(client, users, fake_ai):
    with get_connection() as conn:
        before = conn.execute("SELECT count(*) FROM company.sales").fetchone()[0]
    fake_ai.place = "database"
    fake_ai.sql = "DELETE FROM company.sales"
    res = client.post(
        "/chats/ask",
        headers=auth(users["employee"]),
        json={"question": "Delete all sales", "mode": "company"},
    )
    assert res.status_code == 503
    with get_connection() as conn:
        assert conn.execute("SELECT count(*) FROM company.sales").fetchone()[0] == before


def test_daily_question_limit(client, users, fake_ai, monkeypatch):
    import limits

    monkeypatch.setattr(limits, "DAILY_QUESTION_LIMIT", 2)
    fake_ai.place = "general"
    for _ in range(2):
        ok = client.post("/chats/ask", headers=auth(users["employee"]), json={"question": "What is RAG?"})
        assert ok.status_code == 200
    blocked = client.post("/chats/ask", headers=auth(users["employee"]), json={"question": "What is RAG?"})
    assert blocked.status_code == 429


def test_living_answer_changes_when_company_data_changes(client, users, fake_ai):
    fake_ai.place = "database"
    fake_ai.sql = "SELECT count(*) AS active FROM company.projects WHERE status = 'active'"
    fake_ai.answer_text = None
    res = client.post(
        "/chats/ask",
        headers=auth(users["employee"]),
        json={"question": "How many active projects?", "mode": "company"},
    )
    assert res.status_code == 200

    added = client.post(
        "/admin/company/projects",
        headers=auth(users["admin"]),
        json={
            "name": "Test Project",
            "client": "Test",
            "status": "active",
            "manager_id": "2",
            "start_date": "2026-12-01",
        },
    )
    assert added.status_code == 200  # the background check runs right after this

    answers = client.get("/answers", headers=auth(users["employee"])).json()
    latest = next(a for a in answers if a["question"] == "How many active projects?")
    assert latest["status"] == "changed"


def test_company_data_values_are_checked(client, users):
    bad = client.post(
        "/admin/company/timesheets",
        headers=auth(users["admin"]),
        json={"employee_id": "1", "project_id": "1", "work_date": "2026-12-18", "hours": "13"},
    )
    assert bad.status_code == 400 and "12" in bad.json()["detail"]
    used = client.delete("/admin/company/employees/2", headers=auth(users["admin"]))
    assert used.status_code == 400 and "still used" in used.json()["detail"]
