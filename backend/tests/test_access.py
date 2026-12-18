"""Who can see and change what. These tests use a real test database."""
import psycopg
import pytest

from tests.conftest import PASSWORD, auth

JSON = {"Content-Type": "application/json"}


def test_login_works_and_wrong_passwords_are_limited(client, users):
    good = client.post("/login", json={"email": "employee@test.example", "password": PASSWORD})
    assert good.status_code == 200 and good.json()["token"]
    for _ in range(4):
        bad = client.post("/login", json={"email": "employee@test.example", "password": "wrong"})
        assert bad.status_code == 401
    blocked = client.post("/login", json={"email": "employee@test.example", "password": PASSWORD})
    assert blocked.status_code == 429


def test_unknown_email_gets_the_same_answer_as_a_wrong_password(client, users):
    unknown = client.post("/login", json={"email": "nobody@test.example", "password": "x"})
    assert unknown.status_code == 401


def test_register_makes_a_guest(client, database):
    res = client.post(
        "/register",
        json={"name": "New Person", "email": "New@Test.example", "password": "long-enough-1"},
    )
    assert res.status_code == 200
    me = client.get("/me", headers=auth(res.json()["token"])).json()
    assert me["role"] == "guest" and me["email"] == "new@test.example"
    again = client.post(
        "/register",
        json={"name": "Again", "email": "new@test.example", "password": "long-enough-1"},
    )
    assert again.status_code == 409


@pytest.mark.parametrize("who", ["guest", "employee"])
@pytest.mark.parametrize(
    "method, path",
    [
        ("get", "/admin/users"),
        ("get", "/admin/documents"),
        ("get", "/admin/company"),
        ("get", "/admin/quality"),
        ("delete", "/admin/company/sales/1"),
    ],
)
def test_only_admins_can_use_admin_pages(client, users, who, method, path):
    res = getattr(client, method)(path, headers=auth(users[who]))
    assert res.status_code == 403


def test_demo_admin_can_look_but_not_change(client, users):
    headers = auth(users["demo_admin"])
    listed = client.get("/admin/users", headers=headers)
    assert listed.status_code == 200
    real = [u for u in listed.json() if not u["is_demo"]]
    assert real and all("***@" in u["email"] for u in real)
    for method, path, body in [
        ("post", "/admin/company/sales", {"sale_date": "2026-12-01", "client": "X", "product": "Training", "amount_inr": "1"}),
        ("delete", "/admin/company/sales/1", None),
        ("patch", "/admin/users/1", {"role": "guest"}),
        ("delete", "/admin/users/1", None),
    ]:
        kwargs = {"json": body} if body else {}
        res = getattr(client, method)(path, headers=headers, **kwargs)
        assert res.status_code == 403, (method, path)


def test_admin_cannot_change_own_role(client, users):
    me = client.get("/me", headers=auth(users["admin"])).json()
    res = client.patch(f"/admin/users/{me['id']}", headers=auth(users["admin"]), json={"role": "guest"})
    assert res.status_code == 400


def test_read_only_database_user_cannot_change_data(database):
    from db import get_company_connection

    with pytest.raises(psycopg.Error):
        with get_company_connection() as conn:
            conn.execute("DELETE FROM company.sales")
    with pytest.raises(psycopg.Error):
        with get_company_connection() as conn:
            conn.execute("SELECT * FROM users")
