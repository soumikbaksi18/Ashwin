"""Fixed lines the device speaks, hand-written per language.

Short (≤15 words per sentence), warm, respectful forms (aap / apni / neenga / meeru / tumhi).
Hand-writing them means the common path needs no LLM or translate call, and their audio is
synthesised once and cached. Languages without hand-written lines get the English line
translated by Sarvam at runtime (and cached).
"""

import asyncio
import logging

from app.core.languages import LANGUAGES
from app.services import sarvam
from app.services.store import spawn

log = logging.getLogger(__name__)

P: dict[str, dict[str, str]] = {
    "choose_lang": {
        "en-IN": "Namaste! Vanakkam! Nomoskar! I am Ashwin. Press the orange button and speak in your language.",
        "hi-IN": "नमस्ते! वणक्कम! नमस्कार! मैं अश्विन हूँ। नारंगी बटन दबाकर अपनी भाषा में बोलिए।",
    },
    "tiles": {
        "en-IN": "Please tap your language.",
        "hi-IN": "कृपया अपनी भाषा चुनिए।",
        "bn-IN": "আপনার ভাষা বেছে নিন।",
        "ta-IN": "உங்கள் மொழியைத் தேர்ந்தெடுங்கள்.",
        "te-IN": "మీ భాషను ఎంచుకోండి.",
        "mr-IN": "तुमची भाषा निवडा.",
    },
    "lang_confirm": {
        "en-IN": "You speak English, right?",
        "hi-IN": "आप हिन्दी बोलते हैं, है ना?",
        "bn-IN": "আপনি বাংলা বলেন, তাই তো?",
        "ta-IN": "நீங்கள் தமிழ் பேசுகிறீர்கள், சரியா?",
        "te-IN": "మీరు తెలుగు మాట్లాడతారు, కదా?",
        "mr-IN": "तुम्ही मराठी बोलता, बरोबर ना?",
    },
    "consent": {
        "en-IN": "Namaste, I am Ashwin. Your voice only helps the doctor understand you. Nothing is saved. Shall we start?",
        "hi-IN": "नमस्ते, मैं अश्विन हूँ। आपकी आवाज़ सिर्फ़ डॉक्टर को समझने में मदद करती है। कुछ भी सेव नहीं होता। क्या हम शुरू करें?",
        "bn-IN": "নমস্কার, আমি অশ্বিন। আপনার কথা শুধু ডাক্তারকে বুঝতে সাহায্য করে। কিছুই সেভ হয় না। আমরা কি শুরু করব?",
        "ta-IN": "வணக்கம், நான் அஷ்வின். உங்கள் குரல் டாக்டர் புரிந்துகொள்ள மட்டுமே உதவும். எதுவும் சேமிக்கப்படாது. தொடங்கலாமா?",
        "te-IN": "నమస్కారం, నేను అశ్విన్. మీ మాట డాక్టర్ అర్థం చేసుకోవడానికి మాత్రమే. ఏదీ సేవ్ కాదు. మొదలుపెడదామా?",
        "mr-IN": "नमस्कार, मी अश्विन. तुमचा आवाज फक्त डॉक्टरांना समजण्यासाठी मदत करतो. काहीही सेव्ह होत नाही. सुरू करूया का?",
    },
    "consent_no": {
        "en-IN": "Okay. Please wait, the doctor will talk to you directly.",
        "hi-IN": "ठीक है। कृपया रुकिए, डॉक्टर आपसे सीधे बात करेंगे।",
        "bn-IN": "ঠিক আছে। একটু অপেক্ষা করুন, ডাক্তার আপনার সাথে সরাসরি কথা বলবেন।",
        "ta-IN": "சரி. கொஞ்சம் காத்திருங்கள், டாக்டர் உங்களிடம் நேரடியாகப் பேசுவார்.",
        "te-IN": "సరే. కొంచెం ఆగండి, డాక్టర్ మీతో నేరుగా మాట్లాడతారు.",
        "mr-IN": "ठीक आहे. थोडं थांबा, डॉक्टर तुमच्याशी थेट बोलतील.",
    },
    "q_chief_complaint": {
        "en-IN": "What problem are you having?",
        "hi-IN": "आपको क्या तकलीफ़ है?",
        "bn-IN": "আপনার কী সমস্যা হচ্ছে?",
        "ta-IN": "உங்களுக்கு என்ன பிரச்சனை?",
        "te-IN": "మీకు ఏం సమస్య ఉంది?",
        "mr-IN": "तुम्हाला काय त्रास होतोय?",
    },
    "q_onset_duration": {
        "en-IN": "Since when do you have this problem?",
        "hi-IN": "यह तकलीफ़ कब से है?",
        "bn-IN": "এই সমস্যা কবে থেকে হচ্ছে?",
        "ta-IN": "இந்தப் பிரச்சனை எப்போதிலிருந்து இருக்கிறது?",
        "te-IN": "ఈ సమస్య ఎప్పటి నుండి ఉంది?",
        "mr-IN": "हा त्रास कधीपासून आहे?",
    },
    "q_severity": {
        "en-IN": "How bad is it? Mild, medium, or severe?",
        "hi-IN": "यह कितनी ज़्यादा है? हल्की, मध्यम, या बहुत ज़्यादा?",
        "bn-IN": "এটা কতটা বেশি? অল্প, মাঝারি, না খুব বেশি?",
        "ta-IN": "இது எவ்வளவு அதிகம்? லேசாக, நடுத்தரமாக, அல்லது ரொம்ப அதிகமாக?",
        "te-IN": "ఇది ఎంత ఎక్కువగా ఉంది? కొంచెం, మధ్యస్థం, లేదా చాలా ఎక్కువ?",
        "mr-IN": "हा त्रास किती आहे? थोडा, मध्यम, की खूप जास्त?",
    },
    "q_associated": {
        "en-IN": "Any other problem along with this?",
        "hi-IN": "इसके साथ और कोई परेशानी है?",
        "bn-IN": "এর সাথে আর কোনো সমস্যা আছে?",
        "ta-IN": "இதோடு வேறு ஏதாவது பிரச்சனை இருக்கிறதா?",
        "te-IN": "దీనితో పాటు ఇంకేమైనా సమస్య ఉందా?",
        "mr-IN": "याबरोबर अजून काही त्रास आहे का?",
    },
    "q_medications": {
        "en-IN": "Are you taking any medicines now?",
        "hi-IN": "क्या आप अभी कोई दवा ले रहे हैं?",
        "bn-IN": "আপনি এখন কোনো ওষুধ খাচ্ছেন?",
        "ta-IN": "நீங்கள் இப்போது ஏதாவது மருந்து சாப்பிடுகிறீர்களா?",
        "te-IN": "మీరు ఇప్పుడు ఏమైనా మందులు వేసుకుంటున్నారా?",
        "mr-IN": "तुम्ही सध्या कोणती औषधं घेताय का?",
    },
    "q_allergies": {
        "en-IN": "Are you allergic to any medicine or food?",
        "hi-IN": "क्या आपको किसी दवा या खाने से एलर्जी है?",
        "bn-IN": "কোনো ওষুধ বা খাবারে আপনার অ্যালার্জি আছে?",
        "ta-IN": "ஏதாவது மருந்து அல்லது உணவு ஒவ்வாமை இருக்கிறதா?",
        "te-IN": "ఏదైనా మందు లేదా ఆహారం వల్ల అలర్జీ ఉందా?",
        "mr-IN": "तुम्हाला कोणत्या औषधाची किंवा अन्नाची ॲलर्जी आहे का?",
    },
    "q_pregnancy": {
        "en-IN": "Are you pregnant, or could you be?",
        "hi-IN": "क्या आप गर्भवती हैं, या हो सकती हैं?",
        "bn-IN": "আপনি কি গর্ভবতী, বা হতে পারেন?",
        "ta-IN": "நீங்கள் கர்ப்பமாக இருக்கிறீர்களா, அல்லது இருக்கலாமா?",
        "te-IN": "మీరు గర్భవతిగా ఉన్నారా, లేదా ఉండే అవకాశం ఉందా?",
        "mr-IN": "तुम्ही गरोदर आहात का, किंवा असू शकता का?",
    },
    "readback_q": {
        "en-IN": "Is that right?",
        "hi-IN": "क्या यह सही है?",
        "bn-IN": "এটা কি ঠিক?",
        "ta-IN": "இது சரியா?",
        "te-IN": "ఇది సరైనదేనా?",
        "mr-IN": "हे बरोबर आहे का?",
    },
    "ask_again": {
        "en-IN": "Sorry, I did not understand. Please say it once more.",
        "hi-IN": "माफ़ कीजिए, मैं समझ नहीं पाया। कृपया एक बार फिर बोलिए।",
        "bn-IN": "মাফ করবেন, আমি বুঝতে পারিনি। আর একবার বলুন।",
        "ta-IN": "மன்னிக்கவும், எனக்குப் புரியவில்லை. இன்னொரு முறை சொல்லுங்கள்.",
        "te-IN": "క్షమించండి, నాకు అర్థం కాలేదు. ఇంకోసారి చెప్పండి.",
        "mr-IN": "माफ करा, मला समजलं नाही. कृपया पुन्हा एकदा सांगा.",
    },
    "unclear": {
        "en-IN": "No problem. The doctor will ask you about this.",
        "hi-IN": "कोई बात नहीं। डॉक्टर आपसे इसके बारे में पूछेंगे।",
        "bn-IN": "কোনো অসুবিধা নেই। ডাক্তার এটা নিয়ে আপনাকে জিজ্ঞেস করবেন।",
        "ta-IN": "பரவாயில்லை. டாக்டர் இதைப் பற்றி உங்களிடம் கேட்பார்.",
        "te-IN": "పరవాలేదు. డాక్టర్ దీని గురించి మిమ్మల్ని అడుగుతారు.",
        "mr-IN": "काही हरकत नाही. डॉक्टर तुम्हाला याबद्दल विचारतील.",
    },
    "thanks_done": {
        "en-IN": "Thank you. Please wait, the doctor will see you soon.",
        "hi-IN": "धन्यवाद। कृपया इंतज़ार कीजिए, डॉक्टर जल्दी आपको देखेंगे।",
        "bn-IN": "ধন্যবাদ। একটু অপেক্ষা করুন, ডাক্তার শীঘ্রই আপনাকে দেখবেন।",
        "ta-IN": "நன்றி. கொஞ்சம் காத்திருங்கள், டாக்டர் விரைவில் உங்களைப் பார்ப்பார்.",
        "te-IN": "ధన్యవాదాలు. కొంచెం ఆగండి, డాక్టర్ త్వరలో మిమ్మల్ని చూస్తారు.",
        "mr-IN": "धन्यवाद. थोडं थांबा, डॉक्टर लवकरच तुम्हाला तपासतील.",
    },
    "nudge": {
        "en-IN": "Take your time. Press the orange button and speak.",
        "hi-IN": "आराम से बोलिए। नारंगी बटन दबाकर बोलिए।",
        "bn-IN": "ধীরে সুস্থে বলুন। কমলা বোতাম টিপে কথা বলুন।",
        "ta-IN": "நிதானமாகச் சொல்லுங்கள். ஆரஞ்சு பொத்தானை அழுத்திப் பேசுங்கள்.",
        "te-IN": "నెమ్మదిగా చెప్పండి. ఆరెంజ్ బటన్ నొక్కి మాట్లాడండి.",
        "mr-IN": "सावकाश बोला. नारंगी बटण दाबून बोला.",
    },
    # Hands-free: the mic is already open, so no button to press
    "listening": {
        "en-IN": "Take your time. I am listening.",
        "hi-IN": "आराम से बोलिए, मैं सुन रहा हूँ।",
        "bn-IN": "ধীরে সুস্থে বলুন, আমি শুনছি।",
        "ta-IN": "நிதானமாகச் சொல்லுங்கள், நான் கேட்கிறேன்.",
        "te-IN": "నెమ్మదిగా చెప్పండి, నేను వింటున్నాను.",
        "mr-IN": "सावकाश बोला, मी ऐकत आहे.",
    },
    "closer": {
        "en-IN": "Please come a little closer and speak again.",
        "hi-IN": "कृपया थोड़ा पास आकर फिर से बोलिए।",
        "bn-IN": "একটু কাছে এসে আবার বলুন।",
        "ta-IN": "கொஞ்சம் அருகில் வந்து மீண்டும் பேசுங்கள்.",
        "te-IN": "కొంచెం దగ్గరికి వచ్చి మళ్ళీ చెప్పండి.",
        "mr-IN": "कृपया थोडं जवळ येऊन पुन्हा बोला.",
    },
    "rx_intro": {
        "en-IN": "Your medicines. Please listen carefully.",
        "hi-IN": "आपकी दवाइयाँ। कृपया ध्यान से सुनिए।",
        "bn-IN": "আপনার ওষুধ। মন দিয়ে শুনুন।",
        "ta-IN": "உங்கள் மருந்துகள். கவனமாகக் கேளுங்கள்.",
        "te-IN": "మీ మందులు. జాగ్రత్తగా వినండి.",
        "mr-IN": "तुमची औषधं. कृपया लक्ष देऊन ऐका.",
    },
    "doctor_reask": {
        "en-IN": "The doctor wants to ask again.",
        "hi-IN": "डॉक्टर फिर से पूछना चाहते हैं।",
        "bn-IN": "ডাক্তার আবার জিজ্ঞেস করতে চান।",
        "ta-IN": "டாக்டர் மீண்டும் கேட்க விரும்புகிறார்.",
        "te-IN": "డాక్టర్ మళ్ళీ అడగాలనుకుంటున్నారు.",
        "mr-IN": "डॉक्टरांना पुन्हा विचारायचं आहे.",
    },
    "correction": {
        "en-IN": "Correction:",
        "hi-IN": "सुधार:",
        "bn-IN": "সংশোধন:",
        "ta-IN": "திருத்தம்:",
        "te-IN": "సవరణ:",
        "mr-IN": "दुरुस्ती:",
    },
}

QUESTION_KEYS = {f: f"q_{f}" for f in
                 ("chief_complaint", "onset_duration", "severity", "associated", "medications", "allergies", "pregnancy")}

_translated: dict[tuple[str, str], str] = {}
_audio: dict[tuple[str, str, float | None], bytes] = {}
_audio_locks: dict[tuple[str, str, float | None], asyncio.Lock] = {}


def en(key: str, lang: str | None = None) -> str:
    """The English copy (for the doctor's transcript)."""
    if key == "lang_confirm" and lang in LANGUAGES:
        return f"You speak {LANGUAGES[lang].name}, right?"
    return P[key]["en-IN"]


async def text(key: str, lang: str) -> str:
    """The line in `lang`: hand-written if we have it, else translated from English (cached)."""
    line = P[key].get(lang)
    if line:
        return line
    cached = _translated.get((key, lang))
    if cached:
        return cached
    english = en(key, lang)
    try:
        out = await sarvam.translate(english, "en-IN", lang)
    except Exception as exc:  # network etc.: English is better than silence
        log.warning("phrase translate failed (%s, %s): %s", key, lang, exc)
        return english
    if sarvam.enabled():
        _translated[(key, lang)] = out
    return out


def tts_lang(key: str, lang: str) -> str:
    """choose_lang is a multilingual Hindi-script line; everything else is spoken in `lang`."""
    if key == "choose_lang":
        return "hi-IN"
    return lang


async def audio(key: str, lang: str, pace: float | None = None, *, chain: bool = True) -> bytes | None:
    """Cached TTS for a phrase. `chain`: also start recording the rest of this language's lines."""
    ck = (key, lang, pace)
    if ck in _audio:
        return _audio[ck]
    if not sarvam.enabled():
        return None
    if chain:
        _warm_soon(lang)
    lock = _audio_locks.setdefault(ck, asyncio.Lock())
    async with lock:
        if ck in _audio:
            return _audio[ck]
        try:
            wav = await sarvam.speak(await text(key, lang), tts_lang(key, lang), pace)
        except Exception as exc:
            log.warning("phrase TTS failed (%s, %s): %s", key, lang, exc)
            return None
        if wav:
            _audio[ck] = wav
        return wav


async def name_audio(lang: str) -> bytes | None:
    """A language tile saying its own name aloud ("தமிழ்")."""
    ck = ("__name__", lang, None)
    if ck in _audio:
        return _audio[ck]
    if not sarvam.enabled() or lang not in LANGUAGES:
        return None
    try:
        wav = await sarvam.speak(LANGUAGES[lang].native, lang)
    except Exception as exc:
        log.warning("name TTS failed (%s): %s", lang, exc)
        return None
    if wav:
        _audio[ck] = wav
    return wav


# Sarvam rate-limits bursts, so warming is gentle: two requests at a time, and only what's needed.
_warm_sem = asyncio.Semaphore(2)
_warmed: set[str] = set()
# Said before (or right as) the patient's language is known
_OPENERS = ("lang_confirm", "tiles", "consent")


def _warm_soon(lang: str) -> None:
    """First line in a language: record the rest of that language's lines in the background."""
    if lang in _warmed or lang not in LANGUAGES or not LANGUAGES[lang].curated:
        return
    _warmed.add(lang)
    try:
        spawn(warm([lang]))
    except RuntimeError:  # no running loop (tests calling helpers directly)
        _warmed.discard(lang)


async def warm(langs: list[str] | None = None) -> None:
    """Pre-synthesise fixed lines so a patient never waits on TTS.

    At startup (no langs): the multilingual hello, each language tile's name and the opening lines.
    With langs: every line in those languages (triggered when a patient's language is first used).
    """
    if not sarvam.enabled():
        return

    async def one(coro):
        async with _warm_sem:
            await coro

    if langs is None:
        curated = [code for code, lang in LANGUAGES.items() if lang.curated]
        jobs = [one(audio("choose_lang", "hi-IN", chain=False))]
        jobs += [one(name_audio(lang)) for lang in curated]
        jobs += [one(audio(key, lang, chain=False)) for lang in curated for key in _OPENERS]
    else:
        _warmed.update(langs)
        skip = ("choose_lang", "correction", "readback_q")
        jobs = [one(audio(key, lang)) for lang in langs for key in P if key not in skip]
    await asyncio.gather(*jobs, return_exceptions=True)
    log.info("warmed %d phrase clips", len(_audio))
