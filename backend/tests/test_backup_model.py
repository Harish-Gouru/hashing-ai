"""When Gemini is busy, the app retries, then uses the backup model."""
import pytest
from google.genai import errors

import ai


class Busy(errors.APIError):
    def __init__(self, code=503):
        super().__init__(code, {"error": {"code": code, "message": "busy", "status": "UNAVAILABLE"}})


@pytest.fixture
def traced(monkeypatch):
    calls = []
    monkeypatch.setattr(ai, "record_call", lambda purpose, model, ms, *a, **k: calls.append((model, k.get("error", ""))))
    monkeypatch.setattr(ai.time, "sleep", lambda seconds: None)
    return calls


def test_backup_model_answers_when_main_model_stays_busy(traced):
    def make_call(model):
        if model == "main":
            raise Busy(503)
        return "answer from " + model

    assert ai.call_ai("answer", "main", make_call, backup="backup") == "answer from backup"
    assert [model for model, _ in traced] == ["main", "main", "main", "backup"]


def test_retry_alone_is_enough_when_busy_only_once(traced):
    tries = []

    def make_call(model):
        tries.append(model)
        if len(tries) == 1:
            raise Busy(503)
        return "ok"

    assert ai.call_ai("answer", "main", make_call, backup="backup") == "ok"
    assert tries == ["main", "main"]


def test_no_backup_for_errors_that_are_not_busy(traced):
    def make_call(model):
        raise Busy(400)

    with pytest.raises(ai.AIError, match="Check your Gemini key"):
        ai.call_ai("answer", "main", make_call, backup="backup")
    assert [model for model, _ in traced] == ["main"]


def test_backup_can_be_turned_off(traced):
    def make_call(model):
        raise Busy(503)

    with pytest.raises(ai.AIError):
        ai.call_ai("answer", "main", make_call, backup="none")
    assert {model for model, _ in traced} == {"main"}
