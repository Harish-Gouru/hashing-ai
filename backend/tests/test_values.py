"""Checks that do not need a database: company data values and eval answers."""
from datetime import date
from decimal import Decimal

import pytest

from company_admin import DataError, clean_value
from run_evals import has_text


def test_good_values_are_cleaned():
    assert clean_value("Joined on", "date", "2026-12-18") == date(2026, 12, 18)
    assert clean_value("Hours", "hours", "7.5") == Decimal("7.5")
    assert clean_value("Amount", "int", "90000") == 90000
    assert clean_value("Status", ["active", "completed"], "active") == "active"


@pytest.mark.parametrize(
    "label, kind, value",
    [
        ("Joined on", "date", "18-12-2026"),
        ("Hours", "hours", "13"),
        ("Hours", "hours", "7.25"),
        ("Hours", "hours", "0"),
        ("Amount", "int", "-5"),
        ("Amount", "int", "1e5"),
        ("Status", ["active", "completed"], "maybe"),
        ("Name", "text", "x" * 101),
    ],
)
def test_bad_values_are_refused(label, kind, value):
    with pytest.raises(DataError):
        clean_value(label, kind, value)


@pytest.mark.parametrize(
    "answer, options, expected",
    [
        ("It is 18 days.", "18", True),
        ("It is 180 days.", "18", False),
        ("Contact the IT desk.", "IT", True),
        ("You can do it later.", "IT", False),
        ("Please note this.", "no", False),
        ("Rs. 5,000 per night", "5,000|5000", True),
    ],
)
def test_eval_answer_check(answer, options, expected):
    assert has_text(answer, options) is expected
