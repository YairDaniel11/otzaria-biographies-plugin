"""החלטות עריכה לפי השם המלא, ובמקרה של שם משותף גם לפי שדה מזהה נוסף."""
import json
from pathlib import Path


def _load():
    by_name = {}
    with Path(__file__).with_name("excluded-biographies.json").open(encoding="utf-8") as f:
        for entry in json.load(f):
            name = entry.pop("n")
            by_name.setdefault(name, []).append(entry)
    return by_name


_EXCLUSIONS = _load()


def is_excluded(record):
    for fields in _EXCLUSIONS.get(record["n"], ()):
        if all(record.get(k) == value for k, value in fields.items()):
            return True
    return False
