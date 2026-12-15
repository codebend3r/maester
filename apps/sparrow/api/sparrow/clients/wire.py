"""How a service's answer becomes a typed record: pydantic validates it, field by field.

Each record is a frozen pydantic dataclass. Its fields name the service's own keys
through `validation_alias`, and the types below read a value the way the services
write it: a missing or null string is empty, a missing count is zero. A record is
still built by its own field names, positionally or by keyword, in fakes and tests.
A record whose fields come from more than one key, or from what the client knew
before asking (`context`), reads the raw answer in a `model_validator(mode="before")`,
which sees a dict only for a service's answer, never for a record built in code.
`HttpClient.get_as` (`base.py`) is the one door: an answer it can't read is the
service's error, a `ClientError`, never Sparrow's.
"""

from __future__ import annotations

from typing import Annotated, Any

from pydantic import BeforeValidator, ConfigDict

# Read the service's keys and the record's own names alike.
RECORD = ConfigDict(validate_by_name=True, validate_by_alias=True)


def _text(value: Any) -> Any:
    return value or ""


def _count(value: Any) -> int:
    return int(value or 0)


def int_or_none(value: Any) -> int | None:
    """An id a service may leave out, or render as "" (Seerr's webhook template writes every
    value as a string)."""
    return int(value) if value not in (None, "") else None


def _quality_name(value: Any) -> Any:
    """An arr's `{"quality": {"name": ...}}`, or a name already read."""
    if isinstance(value, dict):
        return (value.get("quality") or {}).get("name")
    return value


Text = Annotated[str, BeforeValidator(_text)]
Count = Annotated[int, BeforeValidator(_count)]
Flag = Annotated[bool, BeforeValidator(bool)]
# Zero, empty or missing reads as None: "no limit", "not set".
MaybeSet = Annotated[int | None, BeforeValidator(lambda value: value or None)]
Quality = Annotated[str, BeforeValidator(lambda value: _quality_name(value) or "")]
MaybeQuality = Annotated[str | None, BeforeValidator(_quality_name)]
