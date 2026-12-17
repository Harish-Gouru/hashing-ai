"""Read the sample PDFs into the database. Run: python load_documents.py"""
import json
from pathlib import Path

from ai import AIError
from db import create_tables
from documents import save_document

FOLDER = Path(__file__).with_name("sample_documents")


def main():
    create_tables()
    files = json.loads((FOLDER / "documents.json").read_text(encoding="utf-8"))
    for file in files:
        data = (FOLDER / file["file_name"]).read_bytes()
        result = save_document(file["file_name"], data, file["access_role"])
        print(f"{file['file_name']}: {result}")
    print("All documents are ready.")


if __name__ == "__main__":
    try:
        main()
    except AIError as error:
        raise SystemExit(f"Stopped: {error}")
