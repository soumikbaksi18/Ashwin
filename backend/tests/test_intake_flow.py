from app.services.store import UNCLEAR
from tests.helpers import client, field, new_patient, offline, said, state, turn  # noqa: F401


def _consent(sid):
    events = turn(sid, "haan")
    assert said(events) == ["What problem are you having?"]


def test_full_intake_hindi():
    s = new_patient(name="Ramesh", age=52, sex="M")
    sid = s["id"]
    assert s["stage"] == "consent"
    assert s["messages"][0]["kind"] == "consent"
    _consent(sid)

    events = turn(sid, "pet mein jalan")
    rb = said(events)[0]
    assert "epigastric burning" in rb and rb.endswith("Is that right?")
    assert any(m["message"]["lexicon"] for m in events if m["type"] == "message" and m["message"]["speaker"] == "patient")

    assert said(turn(sid, "haan ji")) == ["Since when do you have this problem?"]
    assert "3 days" in said(turn(sid, "3 din se"))[0]
    assert said(turn(sid, "haan"))[0].startswith("How bad is it?")
    assert "severe" in said(turn(sid, "bahut zyada"))[0]
    assert said(turn(sid, "haan")) == ["Any other problem along with this?"]
    assert said(turn(sid, "kuch nahi"))[0] == "You said there is no other problem. Is that right?"
    assert said(turn(sid, "haan")) == ["Are you taking any medicines now?"]
    rb = said(turn(sid, "metformin 500"))[0]
    assert "metformin 500" in rb
    assert said(turn(sid, "haan")) == ["Are you allergic to any medicine or food?"]
    turn(sid, "nahi")
    events = turn(sid, "haan")
    assert any(e["type"] == "intake_complete" for e in events)
    assert "the doctor will see you soon" in said(events)[-1]

    st = state(sid)
    assert st["stage"] == "ready"
    assert st["intake_done"] == st["intake_total"] == 6  # male: no pregnancy question
    assert "epigastric burning for 3 days, severe" in st["summary"]["hpi"]
    assert field(st, "medications")["value"] == "metformin 500"
    assert field(st, "allergies")["value"] == "None"
    assert st["red_flags"] == []


def test_answers_given_early_are_skipped():
    sid = new_patient()["id"]
    _consent(sid)
    rb = said(turn(sid, "pet mein jalan 3 din se"))[0]
    assert "for 3 days" in rb
    # duration was already answered: straight to severity
    assert said(turn(sid, "haan"))[0].startswith("How bad is it?")
    assert field(state(sid), "onset_duration")["status"] == "confirmed"


def test_readback_no_asks_again():
    sid = new_patient()["id"]
    _consent(sid)
    turn(sid, "sar dard")
    events = turn(sid, "nahi")
    assert said(events) == ["Sorry, I did not understand. Please say it once more.", "What problem are you having?"]
    assert field(state(sid), "chief_complaint")["attempts"] == 1


def test_unclear_after_two_failed_tries():
    sid = new_patient()["id"]
    _consent(sid)
    turn(sid, "sar dard 2 din se")
    turn(sid, "haan")  # → severity
    events = turn(sid, "hmm")
    assert any(e["type"] == "low_confidence" for e in events)
    assert said(events)[-1].startswith("How bad is it?")
    events = turn(sid, "pata nahi")
    assert said(events)[0] == "No problem. The doctor will ask you about this."
    st = state(sid)
    sev = field(st, "severity")
    assert sev["status"] == "unclear" and sev["value"] == UNCLEAR
    assert st["current_field"] == "associated"
    patient_lines = [m for m in st["messages"] if m["speaker"] == "patient" and m["low_conf"]]
    assert patient_lines, "low-confidence answers are marked for the doctor"


def test_pregnancy_only_for_women_15_to_49():
    young = new_patient(sex="F", age=30)
    old = new_patient(sex="F", age=62)
    man = new_patient(sex="M", age=30)
    assert any(f["key"] == "pregnancy" for f in young["intake"])
    assert not any(f["key"] == "pregnancy" for f in old["intake"])
    assert not any(f["key"] == "pregnancy" for f in man["intake"])


def test_language_detected_and_confirmed_by_voice():
    s = new_patient(patient_lang=None)
    sid = s["id"]
    assert s["stage"] == "language"
    assert s["messages"][0]["text_en"].startswith("Namaste! Vanakkam!")
    events = turn(sid, "நெஞ்சு வலிக்குது")
    assert said(events) == ["You speak Tamil, right?"]
    assert events[-2]["message"]["text"] == "நீங்கள் தமிழ் பேசுகிறீர்கள், சரியா?" or any(
        e["type"] == "message" and e["message"]["text"] == "நீங்கள் தமிழ் பேசுகிறீர்கள், சரியா?" for e in events)
    st = state(sid)
    assert st["patient_lang"] == "ta-IN" and st["awaiting_confirm"]
    assert said(turn(sid, "ஆமா"))[0].startswith("Namaste, I am Ashwin")
    st = state(sid)
    assert st["stage"] == "consent" and st["lang_confirmed"]


def test_language_tiles_when_detection_fails():
    sid = new_patient(patient_lang=None)["id"]
    turn(sid, "hmm")
    assert state(sid)["show_tiles"]
    st = client.post(f"/sessions/{sid}/language", json={"lang": "bn-IN"}).json()
    assert st["stage"] == "consent" and st["patient_lang"] == "bn-IN" and not st["show_tiles"]
    assert st["messages"][-1]["text"].startswith("নমস্কার")


def test_consent_declined():
    sid = new_patient()["id"]
    events = turn(sid, "nahi")
    assert said(events) == ["Okay. Please wait, the doctor will talk to you directly."]
    st = state(sid)
    assert st["stage"] == "ready" and st["summary"]["declined"]


def test_filler_is_not_an_answer():
    sid = new_patient()["id"]
    _consent(sid)
    events = turn(sid, "hmm")
    assert said(events) == ["Sorry, I did not understand. Please say it once more.", "What problem are you having?"]
