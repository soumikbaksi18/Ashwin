from tests.helpers import client, new_patient, offline, said, state, turn  # noqa: F401


def test_health_and_status():
    assert client.get("/health").json() == {"status": "ok"}
    st = client.get("/status").json()
    assert st["integrations"]["sarvam"] is False
    langs = {lang["code"] for lang in client.get("/languages").json()}
    assert {"hi-IN", "bn-IN", "ta-IN", "en-IN", "te-IN", "mr-IN"} <= langs


def test_seeded_demo_patients():
    queue = client.get("/sessions").json()["queue"]
    names = [q["patient"]["name"] for q in queue]
    for name in ("Kamala Subramaniam", "Anwar Hossain", "Ramesh Yadav"):
        assert name in names
    kamala = next(q for q in queue if q["patient"]["name"] == "Kamala Subramaniam")
    assert kamala["priority"] and "Chest pain with sweating" in kamala["red_flags"]
    full = state(kamala["id"])
    assert full["summary"]["hpi"].startswith("68-year-old female presenting with chest pain")
    assert any(t["clinical"] == "chest pain" for t in full["summary"]["terms"])


def test_polling_after_returns_only_new_messages():
    s = new_patient()
    sid, last = s["id"], s["last_message_id"]
    turn(sid, "haan")
    newer = client.get(f"/sessions/{sid}?after={last}").json()
    assert newer["messages"] and all(m["id"] > last for m in newer["messages"])
    assert newer["last_message_id"] == last + 2  # patient "haan" + Ashwin's first question


def test_doctor_turn_is_interpreted_for_the_patient():
    s = new_patient(patient_lang="ta-IN")
    sid = s["id"]
    client.patch(f"/sessions/{sid}", json={"stage": "ready"})
    events = turn(sid, "Take this tablet after food", speaker="doctor")
    msg = next(e["message"] for e in events if e["type"] == "message")
    assert msg["speaker"] == "doctor" and msg["to"] == "patient"
    assert "ta-IN" in msg["translations"]
    assert events[-1]["session"]["stage"] == "consult"


def test_patient_in_consult_goes_to_doctor_as_english():
    sid = new_patient()["id"]
    client.patch(f"/sessions/{sid}", json={"stage": "consult"})
    events = turn(sid, "seene mein dard aur pasina")
    msg = next(e["message"] for e in events if e["type"] == "message")
    assert msg["to"] == "doctor" and msg["lexicon"]
    assert any(e["type"] == "red_flag" for e in events)


def test_doctor_correction_is_respoken():
    sid = new_patient()["id"]
    turn(sid, "haan")
    events = turn(sid, "sar dard")
    pmsg = next(e["message"] for e in events if e["type"] == "message" and e["message"]["speaker"] == "patient")
    st = client.patch(f"/sessions/{sid}/messages/{pmsg['id']}", json={"text_en": "Migraine headache"}).json()
    fixed = next(m for m in st["messages"] if m["id"] == pmsg["id"])
    assert fixed["corrected"] and fixed["text_en"] == "Migraine headache"
    assert st["messages"][-1]["text_en"].startswith("The doctor understood: Migraine headache.")


def test_ask_again_from_dashboard_returns_to_consult():
    sid = new_patient()["id"]
    client.patch(f"/sessions/{sid}", json={"stage": "consult"})
    st = client.post(f"/sessions/{sid}/ask-again", json={"field": "allergies"}).json()
    assert st["stage"] == "intake" and st["current_field"] == "allergies"
    assert [m["text_en"] for m in st["messages"][-2:]] == ["The doctor wants to ask again.",
                                                            "Are you allergic to any medicine or food?"]
    turn(sid, "penicillin")
    turn(sid, "haan")
    st = state(sid)
    assert st["stage"] == "consult"
    assert next(f for f in st["intake"] if f["key"] == "allergies")["value"] == "penicillin"


def test_prompt_nudge_and_voice_without_key():
    sid = new_patient()["id"]
    res = client.post(f"/sessions/{sid}/prompt", json={"key": "nudge"}).json()
    assert res["message"]["text_en"] == "Take your time. Press the orange button and speak."
    # A voice clip without a Sarvam key explains itself instead of failing silently
    import io
    import wave
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(b"\x00\x10" * 16000)
    res = client.post(f"/sessions/{sid}/turn", data={"speaker": "patient"},
                      files={"audio": ("speech.wav", buf.getvalue(), "audio/wav")})
    lines = [line for line in res.text.splitlines() if line.strip()]
    assert '"error"' in lines[-2] and '"done"' in lines[-1]


def test_short_clip_is_ignored():
    import io
    import wave
    sid = new_patient()["id"]
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(b"\x00\x10" * 4000)  # 0.25 s
    res = client.post(f"/sessions/{sid}/turn", data={"speaker": "patient"},
                      files={"audio": ("speech.wav", buf.getvalue(), "audio/wav")})
    assert '"ignored"' in res.text


def test_prompt_listening_line():
    """Hands-free: when the mic is open and the patient is quiet, Ashwin says "I am listening"."""
    s = client.post("/sessions", json={"name": "Quiet", "age": 50, "sex": "F", "patient_lang": "hi-IN"}).json()
    r = client.post(f"/sessions/{s['id']}/prompt", json={"key": "listening"})
    assert r.status_code == 200
    msg = r.json()["message"]
    assert "सुन" in msg["text"] and msg["to"] == "patient"
    assert "audio_langs" in msg
