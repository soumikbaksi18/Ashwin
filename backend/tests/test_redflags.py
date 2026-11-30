from app.services import redflags, store
from tests.helpers import client, new_patient, offline, state, turn  # noqa: F401


def _to_intake(sid):
    turn(sid, "ஆமா")


def test_chest_pain_with_sweating_fires_and_jumps_the_queue():
    sid = new_patient(name="Kamala", age=68, sex="F", patient_lang="ta-IN")["id"]
    _to_intake(sid)
    events = turn(sid, "நெஞ்சு வலிக்குது, வியர்வை வருது")
    flags = [e for e in events if e["type"] == "red_flag"]
    assert flags and flags[0]["flag"]["id"] == "chest_pain_sweating"
    assert flags[0]["message"]["kind"] == "alert"
    queue = client.get("/sessions").json()["queue"]
    assert queue[0]["priority"] is True
    assert any(q["id"] == sid and q["priority"] for q in queue)
    assert "Chest pain with sweating" in state(sid)["red_flags"][0]["label"]


def test_suicidal_thoughts_in_hinglish():
    sid = new_patient()["id"]
    turn(sid, "haan")
    events = turn(sid, "mann udaas hai, jeena nahi chahta")
    assert any(e["type"] == "red_flag" and e["flag"]["id"] == "suicidal" for e in events)


def test_no_false_alarm_for_acidity():
    sid = new_patient()["id"]
    turn(sid, "haan")
    events = turn(sid, "pet mein jalan aur khatti dakar")
    assert not any(e["type"] == "red_flag" for e in events)


def test_rules_directly():
    s = store.create("X", 30, "F", "hi-IN")
    assert set(redflags.detect(s, "She is pregnant and has some bleeding")) == {"pregnancy_bleeding"}
    assert "pregnancy_bleeding" not in redflags.detect(s, "not pregnant, some bleeding from the gums")
    assert "stroke_signs" in redflags.detect(s, "slurred speech since morning")
    assert "fainting" in redflags.detect(s, "he fainted twice")
    baby = store.create("Baby", 0, "M", "hi-IN")
    assert "infant_fever" in redflags.detect(baby, "very high fever since night")
    assert "infant_fever" not in redflags.detect(s, "very high fever since night")
