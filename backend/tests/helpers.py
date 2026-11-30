import json

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    monkeypatch.setattr(get_settings(), "sarvam_api_key", "")


def turn(sid: str, text: str, speaker: str = "patient") -> list[dict]:
    res = client.post(f"/sessions/{sid}/text", json={"text": text, "speaker": speaker})
    assert res.status_code == 200, res.text
    events = [json.loads(line) for line in res.text.splitlines() if line.strip()]
    assert events[-1]["type"] == "done", events
    return events


def said(events: list[dict]) -> list[str]:
    """English of every line Ashwin said to the patient in this turn."""
    return [e["message"]["text_en"] for e in events
            if e["type"] == "message" and e["message"]["speaker"] in ("ashwin", "doctor") and e["message"]["to"] == "patient"]


def state(sid: str) -> dict:
    return client.get(f"/sessions/{sid}").json()


def new_patient(**kw) -> dict:
    body = {"name": "Test", "age": 40, "sex": "M", "patient_lang": "hi-IN", **kw}
    res = client.post("/sessions", json=body)
    assert res.status_code == 200, res.text
    return res.json()


def field(s: dict, key: str) -> dict:
    return next(f for f in s["intake"] if f["key"] == key)
