"""The AI writes SQL, so every query must pass these checks before it runs."""
import pytest

from company_data import QueryError, check_query

ALLOWED = [
    "SELECT count(*) FROM company.projects WHERE status = 'active'",
    "SELECT e.name, sum(t.hours) FROM company.timesheets t "
    "JOIN company.employees e ON e.id = t.employee_id GROUP BY e.name",
    "WITH monthly AS (SELECT sum(amount_inr) AS total FROM company.sales) SELECT * FROM monthly",
]

BLOCKED = [
    "DELETE FROM company.sales",
    "DROP TABLE company.sales",
    "UPDATE company.employees SET name = 'x'",
    "INSERT INTO company.sales VALUES (99, '2026-01-01', 'X', 'Training', 1)",
    "SELECT 1; DROP TABLE company.sales",
    "SELECT * FROM users",
    "SELECT email, password_hash FROM public.users",
    "SELECT * FROM pg_shadow",
    "SELECT * FROM company.sales, users",
    "SELECT * INTO company.copy FROM company.sales",
    "SELECT * FROM company.sales FOR UPDATE",
    "SELECT 1",
    "this is not sql",
]


@pytest.mark.parametrize("query", ALLOWED)
def test_safe_queries_are_allowed(query):
    assert check_query(query)


@pytest.mark.parametrize("query", BLOCKED)
def test_unsafe_queries_are_blocked(query):
    with pytest.raises(QueryError):
        check_query(query)
