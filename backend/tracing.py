"""Tracing: save one row for every AI call, so you can see what the AI does.

Each row has the purpose (plan, answer, embed, ...), the model, how long it
took, how many tokens it used, and the error if it failed. Calls made for the
same question share one trace id, so you can see all the steps of one answer.
"""
import uuid
from contextlib import contextmanager
from contextvars import ContextVar

from db import get_connection

# (trace id, label) of the work that is running now, like ("3f2a...", "ask").
_current: ContextVar[tuple[str, str] | None] = ContextVar("trace", default=None)

KEEP_DAYS = 30


@contextmanager
def trace(label: str):
    """Group all AI calls made inside this block under one trace id."""
    token = _current.set((uuid.uuid4().hex[:16], label))
    try:
        yield _current.get()[0]
    finally:
        _current.reset(token)


def record_call(
    purpose: str,
    model: str,
    milliseconds: int,
    input_tokens: int | None = None,
    output_tokens: int | None = None,
    error: str = "",
) -> None:
    """Save one AI call. A tracing problem must never break an answer."""
    trace_id, label = _current.get() or (None, "other")
    try:
        with get_connection() as conn:
            conn.execute(
                """
                INSERT INTO ai_calls (trace_id, label, purpose, model, milliseconds,
                                      input_tokens, output_tokens, error)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (trace_id, label, purpose, model, milliseconds,
                 input_tokens, output_tokens, error[:300]),
            )
            # Keep only recent rows, so the free database stays small.
            conn.execute(
                "DELETE FROM ai_calls WHERE created_at < now() - make_interval(days => %s)",
                (KEEP_DAYS,),
            )
    except Exception as problem:  # noqa: BLE001 - tracing is best effort
        print(f"Could not save the AI call trace: {problem}")
