import pytest

from app.services import fallback, interpret, sarvam
from tests.helpers import client, new_patient, offline, state  # noqa: F401


def test_full_row():
    out = fallback.parse_rx("Pantoprazole 40 mg once daily before breakfast for 14 days")
    assert out["items"] == [{"drug": "Pantoprazole", "dose": "40 mg", "frequency": "Once daily",
                             "duration": "14 days", "food": "Before breakfast", "slots": ["morning"]}]


def test_hinglish_dictation():
    item = fallback.parse_rx("Paracetamol 650 mg din mein do baar khane ke baad paanch din")["items"][0]
    assert (item["frequency"], item["food"], item["duration"]) == ("Twice daily", "After food", "5 days")


def test_advice_is_separated():
    out = fallback.parse_rx("Aspirin 75 mg once daily, ECG today, come back if pain worsens")
    assert [i["drug"] for i in out["items"]] == ["Aspirin"]
    assert out["advice"] == ["ECG today", "Come back if pain worsens"]


def test_missing_dose_is_never_filled_and_blocks_confirm():
    sid = new_patient()["id"]
    st = client.post(f"/sessions/{sid}/rx/text", json={"text": "Amoxicillin twice daily for 5 days"}).json()
    item = st["rx"]["items"][0]
    assert item["dose"] == "" and item["missing"] == ["dose"]
    assert st["rx"]["complete"] is False
    res = client.post(f"/sessions/{sid}/rx/confirm")
    assert res.status_code == 400 and "dose" in res.json()["detail"]

    item["dose"] = "500 mg"
    st = client.patch(f"/sessions/{sid}/rx", json={"items": [item], "advice": []}).json()
    assert st["rx"]["complete"]
    st = client.post(f"/sessions/{sid}/rx/confirm").json()
    assert st["rx"]["status"] == "confirmed"
    msg = next(m for m in st["messages"] if m["id"] == st["rx"]["message_id"])
    assert msg["kind"] == "rx" and msg["to"] == "patient"
    assert "Amoxicillin 500 mg" in msg["text"]


@pytest.fixture
def fake_translate(monkeypatch):
    """Pretend Sarvam is on; 'translate' by tagging, optionally mangling the masks."""
    mode = {"mangle": False}

    async def translate(text, source, target):
        out = f"[{target}] {text}"
        if mode["mangle"]:
            out = out.replace("XQ", "एक्सक्यू")
        return out

    monkeypatch.setattr(sarvam, "enabled", lambda: True)
    monkeypatch.setattr(sarvam, "translate", translate)
    return mode


@pytest.mark.anyio
@pytest.mark.parametrize("mangle", [False, True])
async def test_term_locking_keeps_drugs_and_numbers(fake_translate, mangle):
    fake_translate["mangle"] = mangle
    src = "Pantoprazole 40 mg: take once a day, before breakfast, for 14 days."
    out, terms = await interpret.translate_locked(src, "en-IN", "ta-IN")
    assert "Pantoprazole" in terms and "40 mg" in terms and "14 days" in terms
    for t in ("Pantoprazole", "40 mg", "14 days"):
        assert t in out
    assert "XQ" not in out
    assert interpret.terms_intact(src, out)
