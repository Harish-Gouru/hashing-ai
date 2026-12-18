"""Check and run the SQL that the AI writes. It can only read company tables."""
import hashlib
import json

import psycopg
import sqlglot
from sqlglot import exp

from db import get_company_connection

MAX_ROWS = 50
COMPANY_TABLES = {"employees", "projects", "timesheets", "sales"}

TABLES_FOR_AI = """company.employees (id, name, department, job_title, joined_on date)
  department is one of: {departments}
company.projects (id, name, client, status, manager_id -> employees.id,
  start_date date, end_date date or NULL)
  status is one of: active, completed, on_hold
company.timesheets (id, employee_id -> employees.id, project_id -> projects.id,
  work_date date, hours)
company.sales (id, sale_date date, client, product, amount_inr)
  product is one of: {products}"""


def tables_for_ai() -> str:
    """Describe the tables with today's departments and products.

    Admins can add new ones in the app, so they are read from the database.
    """
    with get_company_connection() as conn:
        departments = [r[0] for r in conn.execute(
            "SELECT DISTINCT department FROM company.employees ORDER BY 1 LIMIT 30"
        )]
        products = [r[0] for r in conn.execute(
            "SELECT DISTINCT product FROM company.sales ORDER BY 1 LIMIT 30"
        )]
    return TABLES_FOR_AI.format(
        departments=", ".join(departments) or "(none yet)",
        products=", ".join(products) or "(none yet)",
    )


class QueryError(Exception):
    """The query is not allowed or did not work."""


def check_query(query: str) -> str:
    """Allow one SELECT on the company tables. Stop everything else."""
    try:
        statements = sqlglot.parse(query, read="postgres")
    except sqlglot.errors.SqlglotError as error:
        raise QueryError("The query is not valid SQL.") from error
    if len(statements) != 1 or not isinstance(statements[0], exp.Query):
        raise QueryError("Only one SELECT query is allowed.")
    tree = statements[0]

    if tree.find(exp.Insert, exp.Update, exp.Delete, exp.Into, exp.Lock, exp.Command):
        raise QueryError("The query must only read data.")

    # Names made inside the query with WITH are fine to use.
    inner_names = {cte.alias for cte in tree.find_all(exp.CTE)}
    used_company_table = False
    for table in tree.find_all(exp.Table):
        is_company = (
            isinstance(table.this, exp.Identifier)
            and table.db == "company"
            and not table.catalog
            and table.name in COMPANY_TABLES
        )
        is_inner = not table.db and table.name in inner_names
        if not is_company and not is_inner:
            raise QueryError(f"This table is not allowed: {table.sql()}")
        used_company_table = used_company_table or is_company
    if not used_company_table:
        raise QueryError("The query must use a company table.")
    return tree.sql(dialect="postgres")


def run_query(query: str) -> dict:
    safe_query = check_query(query)
    limited = f"SELECT * FROM ({safe_query}) AS result LIMIT {MAX_ROWS + 1}"
    try:
        with get_company_connection() as conn:
            cursor = conn.execute(limited.replace("%", "%%"), ())
            columns = [column.name for column in cursor.description]
            rows = [[to_text(value) for value in row] for row in cursor.fetchall()]
    except psycopg.Error as error:
        message = error.diag.message_primary or "The query failed."
        raise QueryError(message) from error
    return {
        "sql": safe_query,
        "columns": columns,
        "rows": rows[:MAX_ROWS],
        "more_rows": len(rows) > MAX_ROWS,
    }


def to_text(value) -> str:
    return "" if value is None else str(value)


def table_as_text(result: dict) -> str:
    lines = [" | ".join(result["columns"])]
    lines += [" | ".join(row) for row in result["rows"]]
    if not result["rows"]:
        lines.append("(no rows)")
    if result["more_rows"]:
        lines.append(f"(only the first {MAX_ROWS} rows are shown)")
    return "\n".join(lines)


def hash_result(result: dict) -> str:
    """The fingerprint of a query result. The order of the rows does not matter."""
    data = json.dumps([sorted(result["rows"]), result["more_rows"]])
    return hashlib.sha256(data.encode("utf-8")).hexdigest()
