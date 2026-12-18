"""Create or complete the .env file with random secrets. Run: python make_env.py

If .env already exists, only the missing secrets are added.
Your Gemini key and other settings are not changed.
"""
import secrets
from pathlib import Path

env_file = Path(__file__).with_name(".env")
SECRETS = ["JWT_SECRET", "POSTGRES_PASSWORD", "COMPANY_READER_PASSWORD"]

text = env_file.read_text(encoding="utf-8") if env_file.exists() else ""
names = {line.split("=", 1)[0].strip() for line in text.splitlines() if "=" in line}
missing = [name for name in SECRETS if name not in names]

if not missing:
    print(".env already has all secrets. Nothing was changed.")
else:
    if text and not text.endswith("\n"):
        text += "\n"
    for name in missing:
        text += f"{name}={secrets.token_hex(32)}\n"
    env_file.write_text(text, encoding="utf-8")
    print("Added to .env:", ", ".join(missing))
    print("Do not share .env or add it to Git.")
