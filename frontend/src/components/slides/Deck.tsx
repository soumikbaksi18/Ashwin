"use client";

import {
  AudioLines,
  BadgeCheck,
  Building,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  Ear,
  EyeOff,
  FileText,
  HandHeart,
  Hospital,
  Languages,
  Lock,
  Maximize,
  Mic,
  Printer,
  Repeat,
  ShieldCheck,
  Siren,
  Smartphone,
  Stethoscope,
  Users,
  Wifi,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./slides.css";

/* ------------------------------------------------------------------ helpers */

const d = (n: number) => ({ "--d": n }) as CSSProperties;

function Slide({ tone, n, total, active, children }: { tone: "light" | "dark"; n: number; total: number; active: boolean; children: ReactNode }) {
  return (
    <section className={`slide ${tone}`} data-active={active} aria-hidden={!active} aria-roledescription="slide" aria-label={`${n} of ${total}`}>
      {children}
      <footer className="slide-foot">
        <span className="brand">
          <span className="twin-dots">
            <i />
            <i />
          </span>
          ASHWIN
        </span>
        <span>
          {String(n).padStart(2, "0")} / {String(total).padStart(2, "0")}
        </span>
      </footer>
    </section>
  );
}

/* ------------------------------------------------------------------ slides */

function Title() {
  const greetings: [string, CSSProperties][] = [
    ["नमस्ते", { left: -40, top: 60, animationDelay: "0s" }],
    ["வணக்கம்", { right: -60, top: 120, animationDelay: "-1.5s" }],
    ["নমস্কার", { left: -110, top: 380, animationDelay: "-3s" }],
    ["నమస్కారం", { right: -90, top: 470, animationDelay: "-4.5s" }],
    ["Hello", { left: 170, bottom: -6, animationDelay: "-2.2s" }],
  ];
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        Healthcare track · Build for Bharat
      </div>
      <div style={{ marginTop: "auto", marginBottom: "auto", maxWidth: 1000 }}>
        <h1 className="h-xl rv" style={d(1)}>
          Ashwin
        </h1>
        <p className="rv" style={{ ...d(2), marginTop: 40, fontSize: 48, lineHeight: 1.18, fontWeight: 500, letterSpacing: "-0.025em" }}>
          A voice interpreter that sits <br />
          on the doctor’s desk.
        </p>
        <p className="serif rv" style={{ ...d(3), marginTop: 36, fontSize: 38, color: "rgba(238,243,255,.6)" }}>
          “Divine doctors spoke every tongue. <span className="prism">Now yours can too.</span>”
        </p>
        <div className="rv" style={{ ...d(4), display: "flex", gap: 14, marginTop: 56 }}>
          <span className="pill">No app</span>
          <span className="pill">No smartphone</span>
          <span className="pill">No interpreter</span>
          <span className="pill">&lt; ₹2,500 per desk</span>
        </div>
      </div>

      <div className="title-device rv" style={d(3)}>
        {greetings.map(([g, s]) => (
          <span key={g} className="greet" style={s}>
            {g}
          </span>
        ))}
        <div className="shell">
          <div className="grille">
            {Array.from({ length: 27 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <div className="btns">
            <div className="btn-wrap">
              <div className="ptt" data-who="doctor" />
              <div className="btn-label">
                Nasatya<small>doctor</small>
              </div>
            </div>
            <div className="btn-wrap">
              <div className="ptt" data-who="patient" />
              <div className="btn-label">
                Dasra<small>patient</small>
              </div>
            </div>
          </div>
          <div className="led" />
        </div>
      </div>
    </>
  );
}

function Problem() {
  const chain = [
    { t: "Village", s: "sub-centre" },
    { t: "PHC", s: "block level" },
    { t: "District hospital", s: "referred up" },
    { t: "Govt medical college", s: "the last stop", end: true },
  ];
  const stats = [
    { n: "1 : 11,000", l: "government allopathic doctors to people. WHO recommends 1 : 1,000.", s: "National Health Profile 2019" },
    { n: "10,000+", l: "patients through a single big government OPD in a day", s: "e.g. AIIMS New Delhi" },
    { n: "2–5 min", l: "is all each patient gets with the doctor", s: "Government OPDs" },
  ];
  return (
    <>
      <div className="kicker rv" style={{ ...d(0), color: "#ff8a8f" }}>
        01 · The problem
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        Too many patients. Too few doctors. <span className="serif" style={{ color: "#ff8a8f" }}>Minutes to get it right.</span>
      </h2>
      <p className="lede rv" style={d(2)}>
        When care fails at the regional level, patients are referred up, travelling hundreds of kilometres, often into another state and another language, to a
        government hospital that is already overflowing.
      </p>
      <div className="rv" style={{ ...d(3), display: "flex", alignItems: "center", gap: 0, marginTop: 52 }}>
        {chain.map((c) => (
          <div key={c.t} style={{ display: "flex", alignItems: "center", flex: c.end ? "0 0 auto" : 1 }}>
            <div
              style={{
                padding: "18px 26px",
                borderRadius: 18,
                background: c.end ? "rgba(224,70,76,.16)" : "rgba(255,255,255,.05)",
                boxShadow: `inset 0 0 0 1.5px ${c.end ? "rgba(255,138,143,.7)" : "rgba(255,255,255,.12)"}`,
              }}
            >
              <div style={{ fontSize: 28, fontWeight: 600, color: c.end ? "#ffb3b6" : undefined }}>{c.t}</div>
              <div className="mono" style={{ fontSize: 16, letterSpacing: "0.08em", textTransform: "uppercase", color: "rgba(238,243,255,.5)", marginTop: 6 }}>
                {c.s}
              </div>
            </div>
            {!c.end && <div className="flow-arrow" style={{ flex: 1, margin: "0 18px", background: "linear-gradient(90deg, rgba(255,138,143,.15), rgba(255,138,143,.8))" }} />}
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 28, marginTop: "auto" }}>
        {stats.map((x, i) => (
          <div key={x.n} className="card rv" style={{ ...d(4 + i), padding: "38px 40px 32px" }}>
            <div className="stat-num" style={{ fontSize: 96, color: "#ff8a8f" }}>
              {x.n}
            </div>
            <div className="stat-label">{x.l}</div>
            <div className="source" style={{ marginTop: 18, color: "rgba(238,243,255,.4)" }}>
              {x.s}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Residents() {
  const load = [
    { i: <Hospital size={30} />, t: "On duty", b: "Long, back-to-back OPD and ward shifts, often running past 24 hours." },
    { i: <FileText size={30} />, t: "Studying", b: "Exams, theses and rounds, squeezed into whatever time is left." },
    { i: <Languages size={30} />, t: "Translating", b: "Minutes lost decoding a language they don’t speak, through a relative." },
  ];
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        01 · Who carries it
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        The doctor across the desk is usually a resident. <span className="serif prism">Already stretched past the limit.</span>
      </h2>
      <p className="lede rv" style={d(2)}>
        Junior and resident doctors run India’s government OPDs. They study and treat at the same time, with no room left for their own lives, and every patient they
        can’t understand costs minutes they don’t have.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 28, marginTop: 48 }}>
        {load.map((x, i) => (
          <div key={x.t} className="card rv" style={{ ...d(3 + i), padding: "32px 36px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <div className="icon-tile" style={{ background: "#fdeced", color: "#e0464c" }}>
                {x.i}
              </div>
              <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: "-0.02em" }}>{x.t}</div>
            </div>
            <div style={{ marginTop: 16, fontSize: 23, lineHeight: 1.42, color: "#55647e" }}>{x.b}</div>
          </div>
        ))}
      </div>
      <div
        className="rv"
        style={{
          ...d(6),
          marginTop: "auto",
          display: "flex",
          alignItems: "center",
          gap: 28,
          padding: "30px 40px",
          borderRadius: 28,
          color: "#eef3ff",
          background: "linear-gradient(100deg, #0e1f3d 0%, #1a2f5c 100%)",
          boxShadow: "0 30px 60px -30px rgba(11,29,58,.6)",
        }}
      >
        <span className="twin-dots" style={{ transform: "scale(1.6)", marginLeft: 8 }}>
          <i />
          <i />
        </span>
        <div style={{ fontSize: 30, lineHeight: 1.35, fontWeight: 500 }}>
          <b>Ashwin</b> is AI hardware that interprets and transcribes on the desk, closing the gap between doctor and patient and{" "}
          <span className="serif" style={{ color: "#7fe3d6" }}>giving both of them their minutes back.</span>
        </div>
      </div>
    </>
  );
}

function LostInTranslation() {
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        01 · The problem, up close
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        Today, a relative interprets. <span className="serif" style={{ color: "#f4a35c" }}>And edits.</span>
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 120px 1fr", alignItems: "center", gap: 0, marginTop: 64 }}>
        <div className="card rv" style={{ ...d(2), padding: 48 }}>
          <div className="kicker" style={{ color: "#f4a35c" }}>
            Kamala-amma, 68 · speaks only Tamil
          </div>
          <p style={{ marginTop: 28, fontSize: 44, lineHeight: 1.35, fontFamily: "var(--font-taml)", fontWeight: 500 }}>நெஞ்சு வலிக்குது, மூணு நாளா… வியர்வை வருது</p>
          <p className="said" style={{ marginTop: 22, color: "rgba(238,243,255,.7)" }}>
            “My chest hurts, for three days… and I’m sweating.”
          </p>
        </div>
        <div className="rv" style={{ ...d(3), display: "grid", placeItems: "center" }}>
          <div className="flow-arrow" style={{ width: 90 }} />
        </div>
        <div className="card rv" style={{ ...d(4), padding: 48 }}>
          <div className="kicker">What the doctor hears, via her granddaughter</div>
          <p className="said" style={{ marginTop: 28, fontSize: 40 }}>
            “She’s been <span className="lost">having chest pain for three days and</span> feeling tired. <span className="lost">Sweating.</span>”
          </p>
          <p className="said" style={{ marginTop: 22, color: "rgba(238,243,255,.55)", fontSize: 26 }}>
            A cardiac red flag, filtered out before it reached the doctor.
          </p>
        </div>
      </div>
      <div className="rv" style={{ ...d(5), display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 28, marginTop: "auto" }}>
        {[
          ["Filtered", "Relatives shorten, skip or reword what the patient says."],
          ["Unsaid", "Gynae, sexual and mental-health symptoms never get said in front of family."],
          ["Half-understood", "Prescriptions explained in a language the patient barely follows → missed doses, return visits."],
        ].map(([t, b]) => (
          <div key={t} style={{ borderTop: "2px solid rgba(255,255,255,.14)", paddingTop: 22 }}>
            <div style={{ fontSize: 30, fontWeight: 600 }}>{t}</div>
            <div style={{ marginTop: 10, fontSize: 23, lineHeight: 1.4, color: "rgba(238,243,255,.62)" }}>{b}</div>
          </div>
        ))}
      </div>
    </>
  );
}

function UsersSlide() {
  const people = [
    {
      who: "The patient",
      tag: "Primary user · presses Dasra",
      color: "var(--dasra)",
      soft: "#fff1e4",
      icon: <Ear size={34} />,
      points: ["Often elderly, may not read", "No smartphone, no app, no login", "Speaks Tamil, Bengali, Bhojpuri-flavoured Hindi… mixed with “BP”, “sugar”, “tablet”"],
    },
    {
      who: "The doctor",
      tag: "Primary user · presses Nasatya",
      color: "var(--nasatya)",
      soft: "#e8f0ff",
      icon: <Stethoscope size={34} />,
      points: ["Often a resident, studying and on duty at once", "Posted outside their home state; ~3 minutes a patient", "Speaks English or Hinglish; wants a clean note, not a chatbot"],
    },
    {
      who: "The family",
      tag: "Freed up",
      color: "#1b7a43",
      soft: "#e9f7ef",
      icon: <HandHeart size={34} />,
      points: ["Relatives who miss a day’s wages just to come and interpret", "No longer the gatekeeper of sensitive symptoms"],
    },
  ];
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        02 · Our users
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        Two people at one desk. <span className="serif prism">Neither shares the other’s language.</span>
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "1.15fr 1.15fr 1fr", gap: 28, marginTop: 56 }}>
        {people.map((p, i) => (
          <div key={p.who} className="card rv" style={{ ...d(2 + i), padding: "40px 40px 36px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
              <div className="icon-tile" style={{ background: p.soft, color: p.color, width: 72, height: 72 }}>
                {p.icon}
              </div>
              <div>
                <div style={{ fontSize: 36, fontWeight: 600, letterSpacing: "-0.02em" }}>{p.who}</div>
                <div className="mono" style={{ fontSize: 17, letterSpacing: "0.08em", textTransform: "uppercase", color: p.color, marginTop: 6 }}>
                  {p.tag}
                </div>
              </div>
            </div>
            <ul style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 16 }}>
              {p.points.map((pt) => (
                <li key={pt} style={{ display: "flex", gap: 14, fontSize: 24, lineHeight: 1.38, color: "#3a4a66" }}>
                  <span style={{ width: 8, height: 8, borderRadius: 9, background: p.color, flexShrink: 0, marginTop: 13 }} />
                  {pt}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="rv" style={{ ...d(5), marginTop: "auto", display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
        <span className="mono" style={{ fontSize: 20, letterSpacing: "0.1em", textTransform: "uppercase", color: "#8a97ad", marginRight: 4 }}>
          Where
        </span>
        <span className="pill">
          <Building size={20} /> Migrant cities · Bengaluru, Surat
        </span>
        <span className="pill">
          <Hospital size={20} /> Referral hospitals · Vellore, AIIMS
        </span>
        <span className="pill">
          <Stethoscope size={20} /> Out-of-state doctors at PHCs
        </span>
      </div>
    </>
  );
}

function DeviceShowcase() {
  const btn = (cx: number, id: string, label: string) => (
    <g>
      {/* bezel */}
      <ellipse cx={cx} cy={206} rx={66} ry={24} fill="#0a1528" />
      <ellipse cx={cx} cy={204} rx={62} ry={22} fill="url(#ds-bezel)" />
      {/* cap: side + top */}
      <path d={`M${cx - 48} 196 v-20 a48 17 0 0 0 96 0 v20 a48 17 0 0 1 -96 0z`} fill={`url(#ds-${id}-side)`} />
      <ellipse cx={cx} cy={176} rx={48} ry={17} fill={`url(#ds-${id}-top)`} />
      <ellipse cx={cx - 14} cy={171} rx={18} ry={5} fill="#fff" opacity={0.35} />
      <text x={cx} y={262} textAnchor="middle" fontSize={13} fontWeight={600} letterSpacing="0.14em" fill="#8a97ad" fontFamily="var(--font-geist-mono), monospace">
        {label}
      </text>
    </g>
  );
  return (
    <svg viewBox="0 0 620 470" width={620} height={470} role="img" aria-label="The Ashwin desk device">
      <defs>
        <linearGradient id="ds-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6f8fc" />
          <stop offset="1" stopColor="#dfe5ef" />
        </linearGradient>
        <linearGradient id="ds-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d3dae6" />
          <stop offset="1" stopColor="#b9c2d3" />
        </linearGradient>
        <linearGradient id="ds-bezel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a3550" />
          <stop offset="1" stopColor="#141d31" />
        </linearGradient>
        <radialGradient id="ds-doc-top" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#7aa5f5" />
          <stop offset="0.6" stopColor="#2f6fe4" />
          <stop offset="1" stopColor="#1f55bd" />
        </radialGradient>
        <linearGradient id="ds-doc-side" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2459c4" />
          <stop offset="1" stopColor="#173f8f" />
        </linearGradient>
        <radialGradient id="ds-pat-top" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#ffb56e" />
          <stop offset="0.6" stopColor="#f2780c" />
          <stop offset="1" stopColor="#c95c00" />
        </radialGradient>
        <linearGradient id="ds-pat-side" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d26300" />
          <stop offset="1" stopColor="#9a4700" />
        </linearGradient>
        <linearGradient id="ds-ring" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2f6fe4" />
          <stop offset="0.5" stopColor="#2fe0d0" />
          <stop offset="1" stopColor="#f2780c" />
        </linearGradient>
        <filter id="ds-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>

      {/* floor shadow */}
      <ellipse cx={300} cy={420} rx={270} ry={26} fill="#0b1d3a" opacity={0.18} />

      {/* thermal slip rising from the back */}
      <g transform="rotate(-4 470 80)">
        <rect x={420} y={22} width={108} height={150} rx={4} fill="#fbfaf6" stroke="#e3e1d8" />
        <rect x={432} y={38} width={70} height={7} rx={2} fill="#1b1b1b" />
        <text x={432} y={66} fontSize={13} fill="#1b1b1b" fontFamily="var(--font-taml), sans-serif">
          காலை · இரவு
        </text>
        {[80, 92, 104].map((y, i) => (
          <rect key={y} x={432} y={y} width={60 + i * 12} height={4} rx={2} fill="#9aa0aa" />
        ))}
        {Array.from({ length: 25 }, (_, k) => (k * 7) % 5 < 3 && <rect key={k} x={480 + (k % 5) * 7} y={118 + Math.floor(k / 5) * 7} width={6} height={6} fill="#1b1b1b" />)}
      </g>

      {/* body: front face, then top face */}
      <path d="M40 232 L560 232 L560 360 Q560 392 528 392 L72 392 Q40 392 40 360 Z" fill="url(#ds-front)" />
      <path d="M96 150 L504 150 Q526 150 540 166 L560 232 L40 232 L60 166 Q74 150 96 150 Z" fill="url(#ds-top)" stroke="#fff" strokeWidth={2} />
      <path d="M40 232 L560 232" stroke="#fff" strokeOpacity={0.8} strokeWidth={2} />

      {/* LED status ring between the buttons */}
      <ellipse cx={300} cy={196} rx={26} ry={9} fill="none" stroke="url(#ds-ring)" strokeWidth={6} filter="url(#ds-glow)" opacity={0.9} />
      <ellipse cx={300} cy={196} rx={26} ry={9} fill="none" stroke="url(#ds-ring)" strokeWidth={4} />

      {btn(170, "doc", "NASATYA")}
      {btn(430, "pat", "DASRA")}

      {/* front: speaker grille + OLED */}
      <g>
        {Array.from({ length: 4 * 10 }, (_, k) => (
          <circle key={k} cx={86 + (k % 10) * 17} cy={292 + Math.floor(k / 10) * 17} r={4} fill="#8792a8" />
        ))}
      </g>
      <rect x={380} y={282} width={150} height={66} rx={10} fill="#0b1830" />
      <text x={455} y={312} textAnchor="middle" fontSize={20} fill="#5fe3d6" fontFamily="var(--font-deva), sans-serif">
        नमस्ते
      </text>
      <text x={455} y={334} textAnchor="middle" fontSize={11} letterSpacing="0.12em" fill="#5f7aa8" fontFamily="var(--font-geist-mono), monospace">
        LISTENING…
      </text>
    </svg>
  );
}

function Product() {
  const steps = [
    { n: "01", t: "Waiting-room intake", b: "Patient holds Dasra. Up to 7 questions, one at a time, each answer read back.", who: "dasra" },
    { n: "02", t: "Note before they walk in", b: "Structured English summary, red flags, the patient’s own words in quotes.", who: "dash" },
    { n: "03", t: "Live consultation", b: "Doctor holds Nasatya in English or Hinglish. Patient hears their own language.", who: "nasatya" },
    { n: "04", t: "Prescription, read twice", b: "Doctor dictates and confirms. Read slowly, twice. Printed slip + QR voice note.", who: "slip" },
  ];
  const col = (w: string) => (w === "dasra" ? "var(--dasra)" : w === "nasatya" ? "var(--nasatya)" : "var(--accent)");
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        The product
      </div>
      <div className="rv" style={{ ...d(3), position: "absolute", right: 110, top: 70 }}>
        <DeviceShowcase />
        <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: -6 }}>
          {["Pi / ESP32-S3", "Close mic + 3 W speaker", "58 mm slip"].map((x) => (
            <span key={x} className="pill" style={{ fontSize: 17, height: 36, padding: "0 14px" }}>
              {x}
            </span>
          ))}
        </div>
      </div>
      <h2 className="h-lg rv" style={{ ...d(1), maxWidth: 1000 }}>
        One device. Two buttons. <span className="serif prism">The whole visit, in your language.</span>
      </h2>
      <p className="lede rv" style={{ ...d(2), maxWidth: 1000, fontSize: 27 }}>
        Named after the Ashwini Kumaras, the twin physicians of the Vedas. <b className="c-nasatya">Nasatya</b>, “never untrue”, is the doctor’s button.{" "}
        <b className="c-dasra">Dasra</b>, “the one who brings help”, is the patient’s. The button that’s held tells Ashwin who is speaking, so it never guesses.
      </p>
      <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 28, marginTop: "auto" }}>
        {steps.map((s, i) => (
          <div key={s.n} className="card rv" style={{ ...d(3 + i), padding: "36px 34px" }}>
            <div className="mono" style={{ fontSize: 22, color: col(s.who), fontWeight: 600 }}>
              {s.n}
            </div>
            <div style={{ marginTop: 16, fontSize: 32, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{s.t}</div>
            <div style={{ marginTop: 14, fontSize: 23, lineHeight: 1.4, color: "#55647e" }}>{s.b}</div>
          </div>
        ))}
      </div>
    </>
  );
}

function WhyVoice() {
  const reasons = [
    { i: <Smartphone size={32} />, t: "Nothing to install", b: "No phone, app, literacy or login. Press a button and talk." },
    { i: <Users size={32} />, t: "Shared, on the desk", b: "Works in a crowded OPD. The doctor never hands over a personal phone." },
    { i: <Mic size={32} />, t: "Two buttons beat AI guessing", b: "No speaker diarisation, no doctor-language detection: the two least reliable parts of voice AI in a noisy room." },
    { i: <Cpu size={32} />, t: "Cheap to replicate", b: "Raspberry Pi today. ESP32-S3 at under ₹2,500 per desk at scale." },
  ];
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        Why voice, why hardware
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        Care in India happens <span className="serif prism">out loud.</span>
      </h2>
      <p className="lede rv" style={d(2)}>
        These patients describe illness by talking, not typing. Most Indian languages are rarely typed in their own script. A button and a speaker is the only
        interface that reaches them.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 28, marginTop: "auto" }}>
        {reasons.map((r, i) => (
          <div key={r.t} className="card rv" style={{ ...d(3 + i), display: "flex", gap: 28, alignItems: "flex-start", padding: "34px 38px" }}>
            <div className="icon-tile" style={{ flexShrink: 0 }}>
              {r.i}
            </div>
            <div>
              <div style={{ fontSize: 31, fontWeight: 600, letterSpacing: "-0.02em" }}>{r.t}</div>
              <div style={{ marginTop: 8, fontSize: 23, lineHeight: 1.4, color: "rgba(238,243,255,.64)" }}>{r.b}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Safety() {
  const rules = [
    { i: <Repeat size={30} />, t: "Read-back", b: "“You said stomach burning for 3 days. Is that right?” Only confirmed answers reach the note." },
    { i: <Lock size={30} />, t: "Term locking", b: "Drug names, doses, numbers and durations are masked before translation and verified after." },
    { i: <FileText size={30} />, t: "Never fills gaps", b: "A missing dose, frequency or duration stays blank and blocks Confirm." },
    { i: <Siren size={30} />, t: "Red flags", b: "Chest pain + sweating, stroke signs, bleeding in pregnancy → banner, chime, top of queue." },
    { i: <AudioLines size={30} />, t: "Low confidence → ask again", b: "Re-asks once. Two failures become “Unclear – please ask directly”." },
    { i: <EyeOff size={30} />, t: "No audio kept", b: "Push-to-talk only. Voice consent first. Audio is transcribed, then dropped." },
  ];
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        Safety, built into the code
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        An interpreter and a scribe. <span className="serif prism">Never a diagnostician.</span>
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 26, marginTop: "auto" }}>
        {rules.map((r, i) => (
          <div key={r.t} className="card rv" style={{ ...d(2 + i), padding: "34px 36px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <div className="icon-tile" style={{ width: 58, height: 58 }}>
                {r.i}
              </div>
              <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-0.02em" }}>{r.t}</div>
            </div>
            <div style={{ marginTop: 18, fontSize: 23, lineHeight: 1.42, color: "#55647e" }}>{r.b}</div>
          </div>
        ))}
      </div>
      <p className="rv mono" style={{ ...d(8), marginTop: 30, fontSize: 21, color: "#1b7a43", display: "flex", alignItems: "center", gap: 12 }}>
        <BadgeCheck size={24} /> The doctor confirms every prescription before a single word of it is spoken.
      </p>
    </>
  );
}

function HowItWorks() {
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        How it works
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        Press, speak, heard. <span className="serif prism">Under 2.5 seconds a turn.</span>
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 90px 1.25fr 90px 1fr", alignItems: "center", marginTop: "auto" }}>
        <div className="arch-box rv" style={d(2)}>
          <div className="kicker" style={{ fontSize: 18 }}>
            Desk device · /device
          </div>
          <div style={{ marginTop: 22, display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="arch-chip">
              <b className="c-nasatya">Nasatya</b>
              <span>doctor, hold-to-talk</span>
            </div>
            <div className="arch-chip">
              <b className="c-dasra">Dasra</b>
              <span>patient, hold-to-talk</span>
            </div>
            <div className="arch-chip">
              <b>Pi + mic + speaker</b>
              <span>kiosk Chromium</span>
            </div>
          </div>
        </div>
        <div className="flow-arrow rv-x" style={d(3)} />
        <div className="arch-box rv" style={{ ...d(4), boxShadow: "inset 0 0 0 1.5px rgba(159,180,255,.45), 0 0 80px -20px rgba(91,124,240,.6)" }}>
          <div className="kicker" style={{ fontSize: 18 }}>
            FastAPI backend
          </div>
          <div style={{ marginTop: 22, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {[
              ["intake", "7 Qs + read-back"],
              ["interpret", "term-locked"],
              ["rx", "parse · confirm"],
              ["redflags", "rules first"],
              ["lexicon", "133 phrases"],
              ["store", "no audio"],
            ].map(([a, b]) => (
              <div key={a} className="arch-chip" style={{ flexDirection: "column", gap: 4 }}>
                <b className="mono">{a}.py</b>
                <span style={{ textAlign: "left", fontSize: 18 }}>{b}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="flow-arrow rv-x" style={d(5)} />
        <div className="arch-box rv" style={d(6)}>
          <div className="kicker" style={{ fontSize: 18 }}>
            Doctor’s laptop · /dashboard
          </div>
          <div style={{ marginTop: 22, display: "flex", flexDirection: "column", gap: 12 }}>
            {[
              ["Queue", "red flags first"],
              ["Intake note", "SOAP-style"],
              ["Transcript", "bilingual"],
              ["Rx table", "→ slip + QR"],
            ].map(([a, b]) => (
              <div key={a} className="arch-chip">
                <b>{a}</b>
                <span>{b}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="arch-box rv" style={{ ...d(7), marginTop: 36, display: "flex", alignItems: "center", gap: 36, padding: "26px 36px" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brands/sarvam-white.svg" alt="Sarvam AI" style={{ height: 40 }} />
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {["Saaras · speech-to-text", "Sarvam-105B · strict JSON", "Sarvam Translate", "Mayura · language ID", "Bulbul · TTS, slower for elders"].map((x) => (
            <span key={x} className="pill" style={{ fontSize: 20, height: 40 }}>
              {x}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

function DependsOn() {
  const deps = [
    {
      i: <Languages size={30} />,
      what: "Sarvam AI",
      why: "Speech-to-text, translation, the JSON LLM and text-to-speech for 11 Indian languages, on one key.",
      fb: "Offline mode: rule-based understanding + 133-phrase lexicon, typed input. Still runs with no key.",
    },
    {
      i: <Cpu size={30} />,
      what: "Desk hardware",
      why: "Pi 4/5 or ESP32-S3, close mic, wired speaker, two arcade buttons, optional 58 mm printer.",
      fb: "A laptop + USB mic. Keys D and P are the two buttons; same backend, no firmware.",
    },
    {
      i: <Wifi size={30} />,
      what: "A local network",
      why: "Device and doctor’s laptop must reach the backend. OPD Wi-Fi is unreliable.",
      fb: "Phone hotspot. On-device Wi-Fi menu to switch networks; prefer 5 GHz.",
    },
    {
      i: <Stethoscope size={30} />,
      what: "A doctor in the loop",
      why: "Every Rx is confirmed by a clinician. Ashwin never diagnoses.",
      fb: "By design: Confirm is blocked while anything is missing or unclear.",
    },
    {
      i: <ShieldCheck size={30} />,
      what: "Consent & DPDP Act",
      why: "Patients must agree, in their language, before intake starts.",
      fb: "Voice consent first; no audio stored; sessions live in memory only.",
    },
    {
      i: <Hospital size={30} />,
      what: "Hospital buy-in",
      why: "A desk spot, power, and an OPD in-charge willing to pilot.",
      fb: "Starts with one desk, one doctor. No integration with hospital IT needed.",
    },
  ];
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        03 · What it depends on
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        Six dependencies. <span className="serif prism">A fallback for each.</span>
      </h2>
      <div className="card rv" style={{ ...d(2), marginTop: "auto", padding: "8px 36px" }}>
        <div className="dep-row dep-head mono">
          <span />
          <span>We depend on</span>
          <span>Why</span>
          <span>If it fails</span>
        </div>
        {deps.map((x) => (
          <div key={x.what} className="dep-row">
            <div className="icon-tile">{x.i}</div>
            <div className="what">{x.what}</div>
            <div className="why">{x.why}</div>
            <div className="fallback">
              <BadgeCheck size={22} />
              {x.fb}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Launch() {
  const phases = [
    {
      k: "✓",
      now: true,
      when: "Today",
      t: "Working prototype",
      items: ["Desk device + doctor dashboard", "Raspberry Pi kiosk with Wi-Fi menu", "11 languages via Sarvam", "28 offline safety tests passing"],
    },
    {
      k: "1",
      when: "Months 0–3",
      t: "Pilot",
      items: ["2–3 OPDs: a migrant-heavy city + a referral hospital", "One baseline month without Ashwin", "Hindi, Bengali, Tamil first", "Bilingual staff audit every note"],
    },
    {
      k: "2",
      when: "Months 3–9",
      t: "Harden",
      items: ["50 desks", "ESP32-S3 device under ₹2,500", "Grow the lexicon with ASHA & frontline workers", "Thermal slips + QR voice notes"],
    },
    {
      k: "3",
      when: "Months 9–24",
      t: "Scale",
      items: ["1,000 desks ≈ 45 lakh consults/yr", "State health missions + CSR fund devices", "ABHA / ABDM record push", "Offline on-device models"],
    },
  ];
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        04 · Launch plan
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        One desk, then a thousand. <span className="serif prism">Measured at every step.</span>
      </h2>
      <div style={{ position: "relative", marginTop: "auto" }}>
        <div className="phase-rail rv-x" style={d(2)} />
        <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 36 }}>
          {phases.map((p, i) => (
            <div key={p.t} className="rv" style={d(3 + i)}>
              <div className="phase-node" data-now={p.now ? "true" : undefined}>
                {p.k}
              </div>
              <div className="mono" style={{ marginTop: 30, fontSize: 19, letterSpacing: "0.1em", textTransform: "uppercase", color: p.now ? "var(--dot)" : "#9fb4ff" }}>
                {p.when}
              </div>
              <div style={{ marginTop: 10, fontSize: 42, fontWeight: 600, letterSpacing: "-0.03em" }}>{p.t}</div>
              <ul className="phase-list">
                {p.items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Metrics() {
  const m = [
    { n: "> 85%", t: "of patients repeat their dose and timing correctly at exit" },
    { n: "> 95%", t: "of key facts correct in intake notes, audited by bilingual staff" },
    { n: "0", t: "drug or dose errors. Ever.", hot: true },
    { n: "↓", t: "relatives needed to interpret, and 14-day return visits for the same complaint" },
  ];
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        04 · How we’ll know it worked
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        The pilot has a scoreboard <span className="serif prism">before it has a single desk.</span>
      </h2>
      <p className="lede rv" style={d(2)}>
        3 months at 2–3 OPDs, compared against a baseline month without Ashwin. Patient satisfaction by voice survey; doctor satisfaction by a short form.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 28, marginTop: "auto" }}>
        {m.map((x, i) => (
          <div key={x.t} className="card rv" style={{ ...d(3 + i), padding: "44px 40px", ...(x.hot ? { boxShadow: "inset 0 0 0 2px #1b7a43, 0 24px 50px -30px rgba(27,122,67,.45)" } : {}) }}>
            <div className="stat-num" style={{ color: x.hot ? "#1b7a43" : undefined }}>
              {x.hot ? x.n : <span className="prism">{x.n}</span>}
            </div>
            <div className="stat-label">{x.t}</div>
          </div>
        ))}
      </div>
    </>
  );
}

function Scale() {
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        The math
      </div>
      <h2 className="h-lg rv" style={d(1)}>
        Small device. <span className="serif prism">Very large room to grow.</span>
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto 1fr", alignItems: "center", gap: 36, marginTop: "auto", marginBottom: "auto" }}>
        {[
          { n: "4,500", u: "consults / year", b: "per desk: 15 language-mismatched patients a day at a 60–100 patient OPD" },
          { n: "45 lakh", u: "consults / year", b: "from a 1,000-desk rollout in migrant cities and referral hospitals" },
          { n: "1.5 lakh+", u: "Ayushman Arogya Mandirs", b: "plus PHCs and district hospitals as headroom" },
        ].flatMap((x, i, arr) => {
          const card = (
            <div key={x.n} className="rv" style={d(2 + i * 2)}>
              <div className="stat-num" style={{ fontSize: 132 }}>
                <span className="prism">{x.n}</span>
              </div>
              <div style={{ marginTop: 14, fontSize: 30, fontWeight: 600 }}>{x.u}</div>
              <div style={{ marginTop: 12, fontSize: 23, lineHeight: 1.4, color: "rgba(238,243,255,.62)", maxWidth: 440 }}>{x.b}</div>
            </div>
          );
          return i < arr.length - 1
            ? [
                card,
                <ChevronRight key={`a${i}`} size={56} className="rv" style={{ ...d(3 + i * 2), color: "rgba(159,180,255,.5)" }} />,
              ]
            : [card];
        })}
      </div>
      <div className="rv" style={{ ...d(7), display: "flex", gap: 14 }}>
        <span className="pill">
          <Cpu size={20} /> &lt; ₹2,500 hardware per desk at scale
        </span>
        <span className="pill">
          <Printer size={20} /> Optional ₹2–3k thermal printer
        </span>
      </div>
    </>
  );
}

function Close() {
  return (
    <>
      <div className="kicker rv" style={d(0)}>
        Ashwin
      </div>
      <div style={{ marginTop: "auto", marginBottom: "auto" }}>
        <h2 className="rv" style={{ ...d(1), fontSize: 150, lineHeight: 0.95, fontWeight: 600, letterSpacing: "-0.05em" }}>
          No app.
          <br />
          No smartphone.
          <br />
          <span className="serif prism">No interpreter.</span>
        </h2>
        <p className="lede rv" style={{ ...d(2), fontSize: 36, marginTop: 48 }}>
          Every patient heard in their own language. Every doctor understood in theirs.
        </p>
      </div>
      <div className="close-twins rv" style={d(2)}>
        <div className="ptt" data-who="doctor" />
        <div className="ptt" data-who="patient" />
      </div>
      <div className="rv" style={{ ...d(3), display: "flex", gap: 14 }}>
        <span className="pill">
          <Mic size={20} className="c-dasra" /> Try the desk: /device
        </span>
        <span className="pill">
          <Stethoscope size={20} className="c-nasatya" /> Doctor’s view: /dashboard
        </span>
        <span className="pill">
          <Siren size={20} /> Demo: Kamala-amma’s red flag
        </span>
      </div>
    </>
  );
}

const SLIDES: { tone: "light" | "dark"; C: () => ReactNode }[] = [
  { tone: "dark", C: Title },
  { tone: "dark", C: Problem },
  { tone: "light", C: Residents },
  { tone: "dark", C: LostInTranslation },
  { tone: "light", C: UsersSlide },
  { tone: "light", C: Product },
  { tone: "dark", C: WhyVoice },
  { tone: "light", C: Safety },
  { tone: "dark", C: HowItWorks },
  { tone: "light", C: DependsOn },
  { tone: "dark", C: Launch },
  { tone: "light", C: Metrics },
  { tone: "dark", C: Scale },
  { tone: "dark", C: Close },
];

/* ------------------------------------------------------------------ deck */

export function Deck() {
  const total = SLIDES.length;
  const [i, setI] = useState(0);
  const [scale, setScale] = useState(0.5);
  const touchX = useRef<number | null>(null);

  const go = useCallback((n: number) => setI(Math.max(0, Math.min(total - 1, n))), [total]);

  // Start on #slide from the URL, and keep the hash in sync so a slide can be linked.
  useEffect(() => {
    const fromHash = () => {
      const n = parseInt(window.location.hash.slice(1), 10);
      if (n >= 1 && n <= total) setI(n - 1);
    };
    const raf = requestAnimationFrame(fromHash);
    window.addEventListener("hashchange", fromHash);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("hashchange", fromHash);
    };
  }, [total]);
  useEffect(() => {
    window.history.replaceState(null, "", `#${i + 1}`);
  }, [i]);

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        setI((v) => Math.min(total - 1, v + 1));
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        setI((v) => Math.max(0, v - 1));
      } else if (e.key === "Home") setI(0);
      else if (e.key === "End") setI(total - 1);
      else if (e.key === "f" || e.key === "F") toggleFullscreen();
      else if (e.key === "p" || e.key === "P") window.print();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  return (
    <div
      className="deck"
      style={{ "--s": scale } as CSSProperties}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest(".deck-bar")) return;
        go(e.clientX > window.innerWidth / 3 ? i + 1 : i - 1);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(dx < 0 ? i + 1 : i - 1);
        touchX.current = null;
      }}
    >
      <div className="deck-progress" style={{ width: `${((i + 1) / total) * 100}%` }} />
      <div className="deck-stage">
        {SLIDES.map(({ tone, C }, n) => (
          <Slide key={n} tone={tone} n={n + 1} total={total} active={n === i}>
            <C />
          </Slide>
        ))}
      </div>
      <nav className="deck-bar" aria-label="Slide controls">
        <button onClick={() => go(i - 1)} aria-label="Previous slide">
          <ChevronLeft size={18} />
        </button>
        <span className="count">
          {i + 1} / {total}
        </span>
        <button onClick={() => go(i + 1)} aria-label="Next slide">
          <ChevronRight size={18} />
        </button>
        <button onClick={toggleFullscreen} aria-label="Full screen (F)">
          <Maximize size={16} />
        </button>
        <a href="/ashwin-deck.pdf" download aria-label="Download PDF">
          <Download size={16} /> PDF
        </a>
      </nav>
    </div>
  );
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}
