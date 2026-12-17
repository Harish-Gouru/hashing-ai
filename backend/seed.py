"""Load the sample company data. Run: python seed.py"""
from pathlib import Path

from db import get_connection, setup_company_reader

TABLES = ["employees", "projects", "timesheets", "sales"]


def main():
    sql = Path(__file__).with_name("company.sql").read_text(encoding="utf-8")
    with get_connection() as conn:
        conn.execute(sql)
        for table in TABLES:
            count = conn.execute(f"SELECT count(*) FROM company.{table}").fetchone()[0]
            print(f"{table}: {count} rows")
    setup_company_reader()
    print("Sample data is ready.")


if __name__ == "__main__":
    main()
