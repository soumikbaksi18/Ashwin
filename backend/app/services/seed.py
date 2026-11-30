"""Three demo patients, already through intake, so the dashboard has something to show.

1. Kamala-amma, 68, Tamil: chest pain with sweating for 3 days (red flag).
2. Anwar Hossain, 41, Bengali: nausea ("gaa gulono") and fever for 2 days.
3. Ramesh Yadav, 52, Bhojpuri-flavoured Hindi: "pet mein jalan" for 3 weeks.
"""

import time

from app.services import lexicon, redflags, store, summary
from app.services.phrases import QUESTION_KEYS, P
from app.services.store import Session

# (field, patient said (native), English, value, confirmed read-back (native), read-back English)
DEMOS = [
    {
        "name": "Kamala Subramaniam", "age": 68, "sex": "F", "lang": "ta-IN", "ago": 14 * 60,
        "answers": [
            ("chief_complaint", "நெஞ்சு வலிக்குது, மூணு நாளா… வியர்வை வருது",
             "My chest is hurting for three days… I am sweating", "Chest pain with sweating",
             {"onset_duration": "3 days"},
             "நீங்கள் சொன்னது: நெஞ்சு வலி, வியர்வை, 3 நாட்களாக.", "You said: chest pain with sweating, for 3 days."),
            ("severity", "ரொம்ப வலிக்குது, தாங்க முடியல", "It hurts a lot, I can't bear it", "Severe", {},
             "நீங்கள் சொன்னது: ரொம்ப அதிகம்.", "You said it is severe."),
            ("associated", "மூச்சு கொஞ்சம் வாங்குது, இடது கை வலிக்குது",
             "I am a little short of breath, my left arm hurts", "Mild breathlessness; left arm pain", {},
             "நீங்கள் சொன்னது: மூச்சு வாங்குது, இடது கை வலி.", "You said you also have: breathlessness, left arm pain."),
            ("medications", "BP மாத்திரை சாப்பிடுறேன், பேர் தெரியல", "I take a BP tablet, I don't know the name",
             "BP tablet (name not known)", {},
             "நீங்கள் சொன்னது: BP மாத்திரை.", "You said you take: BP tablet (name not known)."),
            ("allergies", "இல்லை, ஒண்ணும் இல்ல", "No, nothing", "None", {},
             "உங்களுக்கு ஒவ்வாமை இல்லை என்று சொன்னீர்கள்.", "You said you have no allergies."),
        ],
    },
    {
        "name": "Anwar Hossain", "age": 41, "sex": "M", "lang": "bn-IN", "ago": 9 * 60,
        "answers": [
            ("chief_complaint", "গা গুলোচ্ছে, বমি বমি লাগছে, আর জ্বর", "I feel nauseous, like vomiting, and fever",
             "Nausea and fever", {},
             "আপনি বললেন: বমি বমি ভাব আর জ্বর।", "You said: nausea and fever."),
            ("onset_duration", "দুই দিন ধরে", "For two days", "2 days", {},
             "আপনি বললেন: ২ দিন ধরে।", "You said: nausea and fever, for 2 days."),
            ("severity", "মাঝারি", "Medium", "Moderate", {},
             "আপনি বললেন: মাঝারি।", "You said it is moderate."),
            ("associated", "গা হাত পা ব্যথা, খিদে নেই", "Body ache, no appetite",
             "Myalgia; loss of appetite", {},
             "আপনি বললেন: গা হাত পা ব্যথা, খিদে নেই।", "You said you also have: body ache, loss of appetite."),
            ("medications", "Dolo 650 খেয়েছি দুবার", "I took Dolo 650 twice", "Dolo 650 (taken twice)", {},
             "আপনি বললেন: Dolo 650।", "You said you take: Dolo 650."),
            ("allergies", "না", "No", "None", {},
             "আপনার কোনো অ্যালার্জি নেই।", "You said you have no allergies."),
        ],
    },
    {
        "name": "Ramesh Yadav", "age": 52, "sex": "M", "lang": "hi-IN", "ago": 4 * 60,
        "answers": [
            ("chief_complaint", "पेट में जरत बा, खट्टी डकार आवत बा", "There is burning in the stomach, sour belching",
             "Epigastric burning with sour eructation", {},
             "आपने कहा: पेट में जलन और खट्टी डकार।", "You said: stomach burning and sour belching."),
            ("onset_duration", "तीन हफ्ता से", "Since three weeks", "3 weeks", {},
             "आपने कहा: 3 हफ़्ते से।", "You said: stomach burning, for 3 weeks."),
            ("severity", "थोड़ा थोड़ा, खाना के बाद ज़्यादा", "A little, more after food", "Mild, worse after meals", {},
             "आपने कहा: हल्की, खाने के बाद ज़्यादा।", "You said it is mild, worse after food."),
            ("associated", "कुछ नहीं", "Nothing", "None", {},
             "आपने कहा: और कोई परेशानी नहीं।", "You said there is no other problem."),
            ("medications", "शुगर की दवा, metformin 500", "Sugar medicine, metformin 500", "Metformin 500", {},
             "आपने कहा: metformin 500।", "You said you take: metformin 500."),
            ("allergies", "नहीं जानते", "Don't know", "Not known", {},
             "आपने कहा: पता नहीं।", "You said: not known."),
        ],
    },
]

YES = {"ta-IN": "ஆமா", "bn-IN": "হ্যাঁ", "hi-IN": "हाँ जी"}


def _add(session: Session, ts: float, **kw):
    msg = session.add_message(**kw)
    msg.ts = ts
    return msg


def load() -> None:
    now = time.time()
    for demo in DEMOS:
        s = store.create(demo["name"], demo["age"], demo["sex"], demo["lang"], None)
        lang = demo["lang"]
        t = now - demo["ago"]
        s.created_at = t
        _add(s, t, speaker="ashwin", to="patient", lang=lang, text=P["consent"][lang], text_en=P["consent"]["en-IN"],
             kind="consent")
        _add(s, t + 4, speaker="patient", to="doctor", lang=lang, text=YES[lang], text_en="Yes")
        t += 8
        for field, said, said_en, value, extra, rb, rb_en in demo["answers"]:
            q = QUESTION_KEYS[field]
            _add(s, t, speaker="ashwin", to="patient", lang=lang, text=P[q][lang], text_en=P[q]["en-IN"],
                 kind="question", field=field)
            hits = lexicon.match(said, said_en, lang=lang)
            terms = [{"said": h["said"], "clinical": h["clinical"]} for h in hits]
            _add(s, t + 5, speaker="patient", to="doctor", lang=lang, text=said, text_en=said_en, field=field,
                 lexicon=terms)
            _add(s, t + 9, speaker="ashwin", to="patient", lang=lang, text=f"{rb} {P['readback_q'][lang]}",
                 text_en=f"{rb_en} {P['readback_q']['en-IN']}", kind="readback", field=field)
            _add(s, t + 12, speaker="patient", to="doctor", lang=lang, text=YES[lang], text_en="Yes")
            for key, v in {field: value, **extra}.items():
                f = s.intake[key]
                f.value, f.status, f.confidence, f.quote, f.terms = v, "confirmed", 0.9, said, terms
            if len(said) > 6:
                s.quotes.append(said)
            t += 16
        _add(s, t, speaker="ashwin", to="patient", lang=lang, text=P["thanks_done"][lang],
             text_en=P["thanks_done"]["en-IN"])
        for flag in redflags.update(s):
            _add(s, t + 1, speaker="ashwin", to="doctor", lang="en-IN", text=f"Red flag: {flag['label']}",
                 text_en=f"Red flag: {flag['label']}", kind="alert")
        s.stage = "ready"
        s.summary = summary.build(s)
        s.updated_at = t
