"""Rate limits: stop one person from using up the free AI limit.

Each try is saved in the rate_events table, so the limits still work
after the backend restarts.
"""
import os

from db import get_connection

DAILY_QUESTION_LIMIT = int(os.environ.get("DAILY_QUESTION_LIMIT", "30"))
DAILY_UPLOAD_LIMIT = int(os.environ.get("DAILY_UPLOAD_LIMIT", "20"))
DAILY_WEB_LIMIT = int(os.environ.get("DAILY_WEB_LIMIT", "10"))
# Guests registered themselves, so they get a smaller share of the free AI limit.
GUEST_DAILY_QUESTION_LIMIT = int(os.environ.get("GUEST_DAILY_QUESTION_LIMIT", "10"))
SIGNUPS_PER_HOUR = int(os.environ.get("SIGNUPS_PER_HOUR", "20"))
LOGIN_TRIES_PER_MINUTE = 5
CHECKS_PER_10_MINUTES = 5

DAY = 24 * 60 * 60


class LimitReached(Exception):
    pass


def use_limit(key: str, max_count: int, seconds: int, message: str) -> None:
    """Count one try for this key. Raise LimitReached if there were too many.

    A try that is stopped is not counted, so waiting is always enough.
    """
    with get_connection() as conn:
        # Only one request with the same key can count at a time.
        conn.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (key,))
        (count,) = conn.execute(
            """SELECT count(*) FROM rate_events
               WHERE key = %s AND created_at > now() - make_interval(secs => %s)""",
            (key, seconds),
        ).fetchone()
        if count >= max_count:
            raise LimitReached(message)
        conn.execute("INSERT INTO rate_events (key) VALUES (%s)", (key,))
        # Remove old tries, so the table stays small.
        conn.execute(
            "DELETE FROM rate_events WHERE key = %s AND created_at < now() - interval '2 days'",
            (key,),
        )


def limit_login(email: str) -> None:
    use_limit(
        f"login:{email.strip().lower()}",
        LOGIN_TRIES_PER_MINUTE,
        60,
        "Too many login tries. Please wait one minute.",
    )


def limit_questions(user_id: int, role: str = "employee") -> None:
    limit = GUEST_DAILY_QUESTION_LIMIT if role == "guest" else DAILY_QUESTION_LIMIT
    use_limit(
        f"ask:{user_id}",
        limit,
        DAY,
        f"You asked {limit} questions in the last 24 hours. "
        "That is the daily limit. Please try again later.",
    )


def limit_demo_logins() -> None:
    use_limit(
        "demo-login",
        60,
        60,
        "Too many demo logins right now. Please wait one minute.",
    )


def limit_signups(email: str) -> None:
    """Few tries for one email, and a total limit for the whole app."""
    use_limit(
        f"signup:{email.strip().lower()}",
        5,
        60 * 60,
        "Too many tries for this email. Please wait one hour.",
    )
    use_limit(
        "signup:all",
        SIGNUPS_PER_HOUR,
        60 * 60,
        "Too many new accounts right now. Please try again in one hour.",
    )


def limit_uploads(user_id: int) -> None:
    use_limit(
        f"upload:{user_id}",
        DAILY_UPLOAD_LIMIT,
        DAY,
        f"You uploaded {DAILY_UPLOAD_LIMIT} files in the last 24 hours. "
        "That is the daily limit. Please try again later.",
    )


def limit_checks(user_id: int) -> None:
    use_limit(
        f"check:{user_id}",
        CHECKS_PER_10_MINUTES,
        10 * 60,
        "You checked many times just now. Please wait a few minutes.",
    )


def limit_web_searches(user_id: int) -> None:
    use_limit(
        f"web:{user_id}",
        DAILY_WEB_LIMIT,
        DAY,
        f"You used all {DAILY_WEB_LIMIT} web searches for the last 24 hours, "
        "so this answer is from general knowledge and may be out of date.",
    )
