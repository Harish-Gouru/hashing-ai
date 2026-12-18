"""Let admins add, edit and delete company data (employees, projects, ...).

Only the tables and columns listed here can be changed. Every value is checked
before it is saved, and table and column names never come from the user.
"""
import re
from datetime import date
from decimal import Decimal, InvalidOperation

import psycopg
from psycopg import errors, sql
from psycopg.rows import dict_row

from db import get_connection

PAGE_SIZE = 50

# For each table: (column, label, type, required). Types:
#   text, date, int, hours, employee (an employee id), project (a project id),
#   or a list of allowed words.
TABLES = {
    "employees": {
        "label": "Employees",
        "order": "id",
        "columns": [
            ("name", "Name", "text", True),
            ("department", "Department", "text", True),
            ("job_title", "Job title", "text", True),
            ("joined_on", "Joined on", "date", True),
        ],
    },
    "projects": {
        "label": "Projects",
        "order": "id",
        "columns": [
            ("name", "Name", "text", True),
            ("client", "Client", "text", True),
            ("status", "Status", ["active", "completed", "on_hold"], True),
            ("manager_id", "Manager", "employee", True),
            ("start_date", "Start date", "date", True),
            ("end_date", "End date", "date", False),
        ],
    },
    "timesheets": {
        "label": "Timesheets",
        "order": "work_date DESC, id DESC",
        "columns": [
            ("employee_id", "Employee", "employee", True),
            ("project_id", "Project", "project", True),
            ("work_date", "Work date", "date", True),
            ("hours", "Hours", "hours", True),
        ],
    },
    "sales": {
        "label": "Sales",
        "order": "sale_date DESC, id DESC",
        "columns": [
            ("sale_date", "Sale date", "date", True),
            ("client", "Client", "text", True),
            ("product", "Product", "text", True),
            ("amount_inr", "Amount (Rs.)", "int", True),
        ],
    },
}

# Where each table is used, for a clear message when a delete is refused.
USED_IN = {
    "employees": "projects (as manager) or timesheets",
    "projects": "timesheets",
}


class DataError(Exception):
    """A value is not allowed, with a message that is safe to show."""


def describe() -> dict:
    """The tables, their columns, and the names to show for employee and project ids."""
    with get_connection() as conn:
        employees = conn.execute(
            "SELECT id, name FROM company.employees ORDER BY name"
        ).fetchall()
        projects = conn.execute(
            "SELECT id, name FROM company.projects ORDER BY name"
        ).fetchall()
    return {
        "tables": [
            {
                "name": name,
                "label": table["label"],
                "columns": [
                    {
                        "name": column,
                        "label": label,
                        "type": kind if isinstance(kind, str) else "choice",
                        "choices": kind if isinstance(kind, list) else [],
                        "required": required,
                    }
                    for column, label, kind, required in table["columns"]
                ],
            }
            for name, table in TABLES.items()
        ],
        "employees": [{"id": i, "name": n} for i, n in employees],
        "projects": [{"id": i, "name": n} for i, n in projects],
    }


def get_table(table: str) -> dict:
    if table not in TABLES:
        raise DataError("This table does not exist.")
    return TABLES[table]


def list_rows(table: str, page: int = 1, search: str = "") -> dict:
    info = get_table(table)
    page = max(page, 1)
    names = ["id"] + [column for column, *_ in info["columns"]]
    words = search.strip()[:100]
    text_columns = [c for c, _, kind, _ in info["columns"] if kind == "text"]
    where = sql.SQL("")
    params: dict = {"limit": PAGE_SIZE, "offset": (page - 1) * PAGE_SIZE}
    if words and text_columns:
        params["p"] = "%" + re.sub(r"([\\%_])", r"\\\1", words) + "%"
        where = sql.SQL(" WHERE ") + sql.SQL(" OR ").join(
            sql.SQL("{} ILIKE %(p)s").format(sql.Identifier(c)) for c in text_columns
        )
    target = sql.Identifier("company", table)
    query = sql.SQL(
        "SELECT {cols} FROM {table}{where} ORDER BY {order} LIMIT %(limit)s OFFSET %(offset)s"
    ).format(
        cols=sql.SQL(", ").join(map(sql.Identifier, names)),
        table=target,
        where=where,
        order=sql.SQL(info["order"]),  # fixed text from TABLES above, never user input
    )
    count = sql.SQL("SELECT count(*) FROM {table}{where}").format(table=target, where=where)
    with get_connection() as conn:
        rows = conn.cursor(row_factory=dict_row).execute(query, params).fetchall()
        total = conn.execute(count, params).fetchone()[0]
    for row in rows:
        for key, value in row.items():
            if isinstance(value, (date, Decimal)):
                row[key] = str(value)
    return {"rows": rows, "total": total, "page": page, "page_size": PAGE_SIZE}


def clean_values(table: str, values: dict) -> dict:
    """Check every column and turn it into the right type."""
    clean = {}
    for column, label, kind, required in get_table(table)["columns"]:
        raw = values.get(column)
        text = "" if raw is None else str(raw).strip()
        if not text:
            if required:
                raise DataError(f"{label} is required.")
            clean[column] = None
            continue
        clean[column] = clean_value(label, kind, text)
    return clean


def clean_value(label: str, kind, text: str):
    if isinstance(kind, list):
        if text not in kind:
            raise DataError(f"{label} must be one of: {', '.join(kind)}.")
        return text
    if kind == "text":
        if len(text) > 100:
            raise DataError(f"{label} can have at most 100 characters.")
        return text
    if kind == "date":
        try:
            return date.fromisoformat(text)
        except ValueError:
            raise DataError(f"{label} must be a date like 2026-12-18.") from None
    if kind in ("int", "employee", "project"):
        if not text.isdigit() or int(text) <= 0 or int(text) > 2_000_000_000:
            raise DataError(f"{label} must be a whole number above 0.")
        return int(text)
    if kind == "hours":
        try:
            hours = Decimal(text)
        except InvalidOperation:
            raise DataError(f"{label} must be a number, like 7.5.") from None
        if not (Decimal("0") < hours <= Decimal("12")) or hours != round(hours, 1):
            raise DataError(f"{label} must be between 0.1 and 12, with at most 1 decimal.")
        return hours
    raise DataError(f"{label} has an unknown type.")


def run_change(table: str, action) -> int:
    """Run one change and turn database errors into clear messages."""
    try:
        with get_connection() as conn:
            return action(conn)
    except errors.ForeignKeyViolation as error:
        if "is still referenced" in str(error):
            raise DataError(
                f"This row is still used in {USED_IN.get(table, 'other data')}. "
                "Change or delete those rows first."
            ) from None
        raise DataError("The chosen employee or project does not exist.") from None
    except errors.CheckViolation:
        raise DataError("One of the values is not allowed.") from None
    except psycopg.Error as error:
        print(f"Company data change failed: {error}")
        raise DataError("The change could not be saved. Please try again.") from None


def add_row(table: str, values: dict) -> int:
    clean = clean_values(table, values)
    target = sql.Identifier("company", table)

    def action(conn) -> int:
        # The id columns have no automatic numbers, so take the next free one.
        # The lock stops two admins from getting the same id at the same time.
        conn.execute(sql.SQL("LOCK TABLE {} IN SHARE ROW EXCLUSIVE MODE").format(target))
        new_id = conn.execute(
            sql.SQL("SELECT COALESCE(MAX(id), 0) + 1 FROM {}").format(target)
        ).fetchone()[0]
        columns = ["id", *clean]
        conn.execute(
            sql.SQL("INSERT INTO {} ({}) VALUES ({})").format(
                target,
                sql.SQL(", ").join(map(sql.Identifier, columns)),
                sql.SQL(", ").join(sql.Placeholder() * len(columns)),
            ),
            [new_id, *clean.values()],
        )
        return new_id

    return run_change(table, action)


def update_row(table: str, row_id: int, values: dict) -> bool:
    clean = clean_values(table, values)
    target = sql.Identifier("company", table)

    def action(conn) -> int:
        return conn.execute(
            sql.SQL("UPDATE {} SET {} WHERE id = %s RETURNING id").format(
                target,
                sql.SQL(", ").join(
                    sql.SQL("{} = %s").format(sql.Identifier(c)) for c in clean
                ),
            ),
            [*clean.values(), row_id],
        ).fetchone()

    return bool(run_change(table, action))


def delete_row(table: str, row_id: int) -> bool:
    get_table(table)
    target = sql.Identifier("company", table)

    def action(conn):
        return conn.execute(
            sql.SQL("DELETE FROM {} WHERE id = %s RETURNING id").format(target), [row_id]
        ).fetchone()

    return bool(run_change(table, action))
