"""Numbers for the admin Quality page: eval scores and AI call stats."""
from psycopg.rows import dict_row

from db import get_connection

DAYS = 7


def quality_report() -> dict:
    with get_connection() as conn:
        cur = conn.cursor(row_factory=dict_row)
        runs = cur.execute(
            """
            SELECT id, started_at, model, note, total, passed
            FROM eval_runs ORDER BY id DESC LIMIT 10
            """
        ).fetchall()
        latest = runs[0]["id"] if runs else None
        by_type = cur.execute(
            """
            SELECT test_type, count(*) AS total, count(*) FILTER (WHERE passed) AS passed,
                   round(avg(seconds)::numeric, 1) AS avg_seconds,
                   round(avg(ai_calls)::numeric, 1) AS avg_ai_calls
            FROM eval_results WHERE run_id = %s
            GROUP BY test_type ORDER BY test_type
            """,
            (latest,),
        ).fetchall()
        failures = cur.execute(
            """
            SELECT test_id, test_type, question, problem, answer
            FROM eval_results WHERE run_id = %s AND NOT passed ORDER BY test_id
            """,
            (latest,),
        ).fetchall()
        purposes = cur.execute(
            """
            SELECT purpose, count(*) AS calls,
                   round(avg(milliseconds)) AS avg_ms,
                   round((percentile_cont(0.95) WITHIN GROUP (ORDER BY milliseconds))::numeric)
                       AS p95_ms,
                   count(*) FILTER (WHERE error <> '') AS errors,
                   COALESCE(sum(input_tokens), 0) AS input_tokens,
                   COALESCE(sum(output_tokens), 0) AS output_tokens
            FROM ai_calls WHERE created_at > now() - make_interval(days => %s)
            GROUP BY purpose ORDER BY calls DESC
            """,
            (DAYS,),
        ).fetchall()
        days = cur.execute(
            """
            SELECT to_char(day, 'DD Mon') AS day, count(ai_calls.id) AS calls,
                   count(ai_calls.id) FILTER (WHERE error <> '') AS errors
            FROM generate_series(current_date - (%s - 1), current_date, interval '1 day') AS day
            LEFT JOIN ai_calls ON ai_calls.created_at::date = day::date
            GROUP BY day ORDER BY day
            """,
            (DAYS,),
        ).fetchall()
        answer_time = cur.execute(
            """
            SELECT round(avg(total_ms)) AS avg_ms, count(*) AS questions
            FROM (
                SELECT trace_id, sum(milliseconds) AS total_ms
                FROM ai_calls
                WHERE label = 'ask' AND created_at > now() - make_interval(days => %s)
                GROUP BY trace_id
            ) AS asked
            """,
            (DAYS,),
        ).fetchone()
        errors = cur.execute(
            """
            SELECT created_at, label, purpose, model, error
            FROM ai_calls WHERE error <> '' ORDER BY id DESC LIMIT 10
            """
        ).fetchall()
    return {
        "days": DAYS,
        "runs": runs,
        "latest_by_type": by_type,
        "latest_failures": failures,
        "purposes": purposes,
        "calls_by_day": days,
        "answer_time": answer_time,
        "recent_errors": errors,
    }
