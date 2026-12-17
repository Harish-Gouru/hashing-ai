"""Create the .env file with a random secret key. Run once: python make_env.py"""
import secrets
from pathlib import Path

env_file = Path(__file__).with_name(".env")

if env_file.exists():
    print(".env already exists. Nothing was changed.")
else:
    env_file.write_text(f"JWT_SECRET={secrets.token_hex(32)}\n", encoding="utf-8")
    print(".env was created. Do not share it or add it to Git.")
