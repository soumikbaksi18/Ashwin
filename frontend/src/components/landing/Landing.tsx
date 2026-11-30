"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Features } from "./Features";
import { Hardware } from "./Hardware";
import "./landing.css";

/** What Ashwin does, scrolling above the headline. */
const TICKER = ["Voice intake", "Live interpretation", "Read-back", "Red-flag alerts", "Term locking", "Rx read aloud"];

const ALL_LANGS = [
  { native: "हिन्दी", greet: "नमस्ते", name: "Hindi" },
  { native: "বাংলা", greet: "নমস্কার", name: "Bengali" },
  { native: "தமிழ்", greet: "வணக்கம்", name: "Tamil" },
  { native: "తెలుగు", greet: "నమస్కారం", name: "Telugu" },
  { native: "मराठी", greet: "नमस्कार", name: "Marathi" },
  { native: "English", greet: "Hello", name: "English" },
  { native: "ಕನ್ನಡ", greet: "ನಮಸ್ಕಾರ", name: "Kannada" },
  { native: "ગુજરાતી", greet: "નમસ્તે", name: "Gujarati" },
  { native: "മലയാളം", greet: "നമസ്കാരം", name: "Malayalam" },
  { native: "ਪੰਜਾਬੀ", greet: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", name: "Punjabi" },
  { native: "ଓଡ଼ିଆ", greet: "ନମସ୍କାର", name: "Odia" },
];

const STEPS = [
  { n: "01", title: "Waiting-room intake", body: "The patient taps Dasra once and just talks. Ashwin asks up to seven follow-ups, one at a time, and reads each answer back.", by: "Dasra · patient" },
  { n: "02", title: "Note before they walk in", body: "A structured English summary with red flags and the patient's own words is already on the doctor's screen.", by: "Doctor dashboard" },
  { n: "03", title: "Live consultation", body: "The doctor taps Nasatya once and speaks English or Hinglish. The patient hears it in their language and simply answers: the mic passes back and forth by itself.", by: "Nasatya · doctor" },
  { n: "04", title: "Prescription, read twice", body: "The doctor dictates and confirms. Ashwin reads it slowly, twice, in the patient's language, and prints a slip.", by: "Take-home slip" },
];

/** Who it's built for: the doctor on a 3-minute consult. */
const MERCHANT = [
  { title: "Practise in any state", body: "A Bengali resident in Delhi, a Hindi-speaking doctor at a Tamil Nadu PHC. Each hears the patient in their own language." },
  { title: "History before the consult", body: "Onset, duration, severity, medicines, allergies: taken in the waiting room, so your minutes go to examination." },
  { title: "Know where to ask again", body: "Low-confidence words are underlined in amber with an Ask again button. Two failed tries become “please ask directly”." },
  { title: "Fix any line", body: "Tap a transcript line to correct it. The corrected version is spoken to the patient again." },
];

/** What Ashwin runs on, and the safety rules built into it. */
const PARTNERS = [
  {
    key: "sarvam",
    logo: "/brands/sarvam.svg",
    name: "Sarvam AI",
    href: "https://www.sarvam.ai",
    role: "Voice, language and AI",
    body: "Every word Ashwin hears, understands, translates and speaks runs on Sarvam's models, built for Indian languages and code-mixed speech.",
    stat: "11",
    statLabel: "languages heard and spoken",
    uses: [
      ["Saaras", "speech-to-text, Indic + code-mixed"],
      ["Sarvam-105B", "intake extraction, strict JSON"],
      ["Sarvam Translate", "doctor ↔ patient"],
      ["Mayura", "language detection"],
      ["Bulbul", "warm voice, slower for elders"],
      ["Lexicon", "colloquial → clinical terms"],
    ],
  },
  {
    key: "safety",
    logo: null,
    name: "Clinical safety",
    href: "#security",
    role: "Interpreter, never diagnostician",
    body: "Ashwin interprets and takes notes. The doctor stays in charge of every decision, and every prescription is confirmed before it's spoken.",
    stat: "0",
    statLabel: "drug names or doses ever translated",
    uses: [
      ["Read-back", "every answer confirmed by voice"],
      ["Term locking", "drugs, doses, numbers kept verbatim"],
      ["Never fills gaps", "missing dose = ask the doctor"],
      ["Red flags", "banner, chime, top of the queue"],
      ["Low confidence", "re-ask, never guess"],
      ["No audio kept", "processed, then discarded"],
    ],
  },
] as const;

const TRUST = [
  { title: "Nothing is saved", body: "Patient audio is transcribed and discarded. Consent is asked by voice, in the patient's language, before intake starts." },
  { title: "No phone, no app, no login", body: "The patient presses a button and talks. Built for elders who can't read and don't own a smartphone." },
  { title: "The doctor confirms every Rx", body: "Missing doses, frequencies or durations are left blank and flagged. Ashwin reads nothing out until the doctor taps Confirm." },
];

const KEYS = [
  { q: 0, tip: 0.3, half: 0.34, soft: 0.22 },
  { q: 0.03, tip: 0.45, half: 0.38, soft: 0.26 },
  { q: 0.08, tip: 0.65, half: 0.38, soft: 0.22 },
  { q: 0.18, tip: 0.8, half: 0.38, soft: 0.22 },
  { q: 0.4, tip: 0.95, half: 0.38, soft: 0.19 },
  { q: 0.66, tip: 1.05, half: 0.46, soft: 0.16 },
  { q: 0.87, tip: 1.05, half: 0.66, soft: 0.13 },
  { q: 1.15, tip: 1.1, half: 0.9, soft: 0.1 },
  { q: 1.43, tip: 1.3, half: 1.6, soft: 0.1 },
  { q: 1.8, tip: 2.4, half: 3.0, soft: 0.1 },
];

type Char = { el: HTMLElement; i: number; n: number; hl: boolean };

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function smoothstep(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function hexRgb(hex: string) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] as const;
}

function mixHex(a: string, b: string, t: number) {
  const A = hexRgb(a);
  const B = hexRgb(b);
  const u = smoothstep(t);
  return [
    Math.round(lerp(A[0], B[0], u)),
    Math.round(lerp(A[1], B[1], u)),
    Math.round(lerp(A[2], B[2], u)),
  ] as const;
}

function rgba(rgb: readonly [number, number, number], a: number) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

function sampleKeys(q: number) {
  if (q <= KEYS[0].q) return { tip: KEYS[0].tip, half: KEYS[0].half, soft: KEYS[0].soft };
  if (q >= KEYS[KEYS.length - 1].q) {
    const k = KEYS[KEYS.length - 1];
    return { tip: k.tip, half: k.half, soft: k.soft };
  }
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i];
    const b = KEYS[i + 1];
    if (q >= a.q && q <= b.q) {
      const t = (q - a.q) / (b.q - a.q);
      return {
        tip: lerp(a.tip, b.tip, t),
        half: lerp(a.half, b.half, t),
        soft: lerp(a.soft, b.soft, t),
      };
    }
  }
  return { tip: KEYS[0].tip, half: KEYS[0].half, soft: KEYS[0].soft };
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1e-9;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return Math.hypot(px - qx, py - qy);
}

function splitLetters(root: HTMLElement): Char[] {
  // React Strict Mode remounts effects without resetting DOM — never nest a second split.
  const existing = [...root.querySelectorAll<HTMLElement>(".c")];
  if (existing.length) {
    for (const el of existing) {
      if (el.querySelector(".c")) {
        el.style.opacity = "";
        el.style.filter = "";
        el.style.color = "";
      }
    }
    const leaves = existing.filter((el) => !el.querySelector(".c"));
    const n = leaves.length || 1;
    return leaves.map((el, i) => ({ el, i, n, hl: !!el.closest(".hl") }));
  }

  const chars: Char[] = [];
  const walk = (node: Node, hl: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      if (!text) return;
      const frag = document.createDocumentFragment();
      const words = text.split(/(\s+)/);
      for (const part of words) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
          continue;
        }
        const w = document.createElement("span");
        w.className = "w";
        for (const ch of part) {
          const s = document.createElement("span");
          s.className = "c";
          s.textContent = ch;
          w.appendChild(s);
          chars.push({ el: s, i: 0, n: 0, hl });
        }
        frag.appendChild(w);
      }
      node.parentNode?.replaceChild(frag, node);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (el.tagName === "BR") return;
    const nextHl = hl || el.classList.contains("hl");
    [...el.childNodes].forEach((c) => walk(c, nextHl));
  };
  walk(root, false);
  const n = chars.length || 1;
  chars.forEach((c, i) => {
    c.i = i;
    c.n = n;
  });
  return chars;
}

function paint(
  chars: Char[],
  p: number,
  spread: number,
  final: string,
  accent: string,
  ghost: string,
  floor = 0,
) {
  const g = hexRgb(ghost);
  const a = hexRgb(accent);
  const f = hexRgb(final);
  const fa = hexRgb("#5b7cf0");
  for (const c of chars) {
    const t = Math.min(1, Math.max(0, (p * (1 + spread) - c.i / c.n) / spread));
    let op = 0;
    let blur = 8;
    let rgb = g;
    if (t <= 0) {
      op = 0;
      blur = 8;
      rgb = g;
    } else if (t < 0.35) {
      const u = t / 0.35;
      op = u;
      blur = lerp(8, 1.5, u);
      rgb = g;
    } else if (t < 0.7) {
      const u = (t - 0.35) / 0.35;
      op = 1;
      blur = lerp(1.5, 0, u);
      rgb = [Math.round(lerp(g[0], a[0], u)), Math.round(lerp(g[1], a[1], u)), Math.round(lerp(g[2], a[2], u))];
    } else {
      const u = (t - 0.7) / 0.3;
      op = 1;
      blur = 0;
      const end = c.hl ? fa : f;
      rgb = [Math.round(lerp(a[0], end[0], u)), Math.round(lerp(a[1], end[1], u)), Math.round(lerp(a[2], end[2], u))];
    }
    c.el.style.opacity = String(Math.max(floor, op));
    c.el.style.color = rgba(rgb, 1);
    c.el.style.filter = blur > 0.05 ? `blur(${blur}px)` : "none";
  }
}

function Chevron({ size = 12 }: { size?: number }) {
  return (
    <svg viewBox="0 0 12 12" width={size} height={size} aria-hidden>
      <path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="#0b1d3a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DemoBtn({ className = "", label = "Try the device", href = "/device" }: { className?: string; label?: string; href?: string }) {
  return (
    <Link href={href} className={`btn ${className}`.trim()}>
      <span className="lbl">{label}</span>
      <span className="dot" aria-hidden>
        <Chevron />
      </span>
    </Link>
  );
}

export function Landing() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const canvas = root.querySelector<HTMLCanvasElement>("#bg");
    const nav = root.querySelector<HTMLElement>("#nav");
    const h1 = root.querySelector<HTMLElement>("#h1");
    const stmt = root.querySelector<HTMLElement>("#stmt");
    const h2 = root.querySelector<HTMLElement>("#h2");
    const row = root.querySelector<HTMLElement>("#row");
    const split = root.querySelector<HTMLElement>("#split");
    if (!canvas || !nav || !h1 || !stmt || !h2 || !row || !split) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const CW = 96;
    const CH = 60;
    const img = ctx.createImageData(CW, CH);

    // Snapshot HTML so React Strict Mode cleanup can restore a clean tree.
    const snap = new Map<HTMLElement, string>([
      [h1, h1.innerHTML],
      [stmt, stmt.innerHTML],
      [h2, h2.innerHTML],
    ]);

    const h1Chars = splitLetters(h1);
    const stmtChars = splitLetters(stmt);
    const h2Chars = splitLetters(h2);
    paint(h1Chars, 0, 0.35, "#0b1d3a", "#3f7cff", "#ffffff");
    paint(stmtChars, 0, 0.16, "#0b1d3a", "#3f7cff", "#7f9cc4", 0.22);
    paint(h2Chars, 0, 0.35, "#ffffff", "#8fe6f4", "#5c6f92");

    let tip = -0.3;
    let half = 0.3;
    let soft = 0.1;
    let tipT = tip;
    let halfT = half;
    let softT = soft;
    let introDone = false;
    const t0 = performance.now();
    let raf = 0;
    const state = { alive: true };

    const edge: { x: number; y: number }[] = new Array(48);

    function signedDist(px: number, py: number, tipV: number, halfV: number) {
      const aspect = innerWidth / innerHeight;
      let best = 1e9;
      for (let i = 0; i < 47; i++) {
        const a = edge[i];
        const b = edge[i + 1];
        best = Math.min(best, distToSegment(px, py, a.x, a.y, b.x, b.y));
      }
      const inside = py < tipV && px < halfV * aspect * Math.pow(Math.max(0, 1 - py / tipV), 0.72);
      return inside ? -best : best;
    }

    function rebuildEdge(tipV: number, halfV: number) {
      const aspect = innerWidth / innerHeight;
      for (let i = 0; i < 48; i++) {
        const yy = -0.3 + ((tipV - -0.3) * i) / 47;
        const CX = halfV * aspect * Math.pow(Math.max(0, 1 - yy / tipV), 0.72);
        edge[i] = { x: CX, y: yy };
      }
    }

    function drawBowl(now: number) {
      const driftTip = Math.sin(now * 0.00033 + 1.3) * 0.02;
      const driftHalf = Math.sin(now * 0.0005) * 0.015;
      const tipV = tip + driftTip;
      const halfV = half + driftHalf;
      rebuildEdge(tipV, halfV);
      const RND = 0.25;
      const aspect = innerWidth / innerHeight;
      const data = img.data;

      for (let y = 0; y < CH; y++) {
        const py = y / (CH - 1);
        for (let x = 0; x < CW; x++) {
          const nx = x / (CW - 1);
          const px = Math.abs(nx - 0.5) * aspect;
          const sd = signedDist(px, py, tipV, halfV) - RND;
          const g = 1 - smoothstep((sd + soft) / (2 * soft));
          let rgb: readonly [number, number, number];
          if (g < 0.38) rgb = mixHex("#ffffff", "#d2daff", g / 0.38);
          else rgb = mixHex("#d2daff", "#8fd5f1", (g - 0.38) / 0.62);
          const i = (y * CW + x) * 4;
          data[i] = rgb[0];
          data[i + 1] = rgb[1];
          data[i + 2] = rgb[2];
          data[i + 3] = 255;
        }
      }
      ctx!.putImageData(img, 0, 0);
    }

    function onScroll() {
      const q = scrollY / innerHeight;
      const sampled = sampleKeys(q);
      tipT = sampled.tip;
      halfT = sampled.half;
      softT = sampled.soft;

      const s = Math.min(1, Math.max(0, (q - 0.5) / 0.6));
      const rise = 0.205 * (1 - s) * (1 - s) * innerHeight;
      stmt!.style.transform = `translateY(${rise}px)`;
      const p = Math.min(1, Math.max(0, (q - 0.4) / 1.15));
      paint(stmtChars, p, 0.16, "#0b1d3a", "#3f7cff", "#7f9cc4", 0.22);
      nav!.classList.toggle("on", q > 0.5);

      const splitTop = split!.getBoundingClientRect().top;
      const p2 = Math.min(1, Math.max(0, (0.8 - splitTop / innerHeight) / 0.65));
      paint(h2Chars, p2, 0.35, "#ffffff", "#8fe6f4", "#5c6f92");
      row!.classList.toggle("on", p2 > 0.92);
    }

    // Sections below the fold: reveal once, as they arrive
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -12% 0px" },
    );
    root.querySelectorAll(".reveal").forEach((el) => io.observe(el));
    root.classList.add("reveal-on");

    function loop(now: number) {
      if (!state.alive) return;
      try {
        const elapsed = now - t0;

        if (!introDone) {
          if (elapsed < 250) {
            tip = -0.3;
            half = 0.3;
            soft = 0.1;
          } else if (elapsed < 250 + 1050) {
            const u = smoothstep((elapsed - 250) / 1050);
            const rest = sampleKeys(0);
            tip = lerp(-0.3, rest.tip, u);
            half = lerp(0.3, rest.half, u);
            soft = lerp(0.1, rest.soft, u);
          } else {
            introDone = true;
            const rest = sampleKeys(scrollY / innerHeight);
            tip = rest.tip;
            half = rest.half;
            soft = rest.soft;
            tipT = tip;
            halfT = half;
            softT = soft;
          }
        } else {
          tip += (tipT - tip) * 0.12;
          half += (halfT - half) * 0.12;
          soft += (softT - soft) * 0.12;
        }

        const hp = Math.min(1, Math.max(0, (elapsed - 180) / 1250));
        paint(h1Chars, hp, 0.35, "#0b1d3a", "#3f7cff", "#ffffff");

        drawBowl(now);
        onScroll();
      } catch (err) {
        console.error("Landing loop", err);
      }
      if (state.alive) raf = requestAnimationFrame(loop);
    }

    const onScrollPassive = () => onScroll();
    const onResize = () => onScroll();

    root.classList.remove("ready");
    void root.offsetWidth;
    root.classList.add("ready");
    raf = requestAnimationFrame(loop);
    onScroll();

    window.addEventListener("scroll", onScrollPassive, { passive: true });
    window.addEventListener("resize", onResize);

    return () => {
      state.alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScrollPassive);
      window.removeEventListener("resize", onResize);
      io.disconnect();
      root.classList.remove("ready", "reveal-on");
      snap.forEach((html, el) => {
        el.innerHTML = html;
      });
    };
  }, []);

  return (
    <div className="ta-landing" ref={rootRef}>
      <div className="atmo">
        <canvas id="bg" width={96} height={60} />
      </div>

      <header className="nav" id="nav">
        <Link href="/" className="brand" aria-label="Ashwin">
          <svg viewBox="0 0 26 26" aria-hidden>
            <circle cx="13" cy="13" r="13" fill="#0b1d3a" />
            <path d="M5.2 9.4a3 3 0 0 1 3-3h3.1a2.4 2.4 0 0 1 2.4 2.4v3.4a2.4 2.4 0 0 1-2.4 2.4H9.4l-2.6 2.2v-2.3a2.6 2.6 0 0 1-1.6-2.4z" fill="#2f6fe4" />
            <path d="M20.8 13.8a3 3 0 0 0-3-3h-3.1a2.4 2.4 0 0 0-2.4 2.4v3.4a2.4 2.4 0 0 0 2.4 2.4h1.9l2.6 2.2v-2.3a2.6 2.6 0 0 0 1.6-2.4z" fill="#f2780c" />
            <circle cx="13" cy="13" r="1.2" fill="#fff" />
          </svg>
          Ashwin
        </Link>

        <nav className="navlinks" aria-label="Primary">
          <a href="#product">Product</a>
          <a href="#hardware">Hardware</a>
          <a href="#languages">Languages</a>
          <a href="#merchants">Doctors</a>
          <a href="#security">Privacy</a>
          <a href="#resources">Try it</a>
        </nav>

        <div className="nav-right">
          <Link href="/dashboard" className="login">
            Dashboard
          </Link>
          <div className="navcta">
            <DemoBtn />
          </div>
        </div>
      </header>

      <main>
        <section className="hero" id="hero">
          {/* two voices meeting in the middle: doctor from one side, patient from the other */}
          <div className="waves-l" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ width: 70 + i * 22, animationDelay: `${i * 0.25}s` }} />
            ))}
          </div>
          <div className="waves-r" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ width: 70 + i * 22, animationDelay: `${i * 0.25}s` }} />
            ))}
          </div>

          <div className="hero-in">
            <div className="ticker fade-up" aria-hidden>
              <div className="ticker-track">
                {[0, 1].map((k) => (
                  <div className="ticker-row" key={k}>
                    {TICKER.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <h1 id="h1">
              Meet <span className="hl">Ashwin</span>, the interpreter{" "}
              <br />
              on every doctor&apos;s desk
            </h1>

            <p className="hero-sub fade-up">
              The patient speaks in their mother tongue. The doctor hears clinical English. Both leave with the right
              information. Divine doctors spoke every tongue; now yours can too.
            </p>

            <div className="hero-ctas fade-up">
              <DemoBtn className="lg" label="Try the device" />
              <a href="#product" className="book">
                <span className="book-orb" aria-hidden />
                <span className="book-tx">
                  <strong>See a visit, end to end</strong>
                  <small>
                    <span className="gdot" aria-hidden />
                    Intake, consult, prescription
                  </small>
                </span>
              </a>
            </div>

            <p className="built-row fade-up">
              <span className="built">
                <span>Built with</span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brands/sarvam.svg" alt="Sarvam AI" className="b-sarvam" />
              </span>
            </p>
          </div>

          <div className="speaks fade-up">
            <p>Listens to patients in</p>
            <div className="speaks-mq" aria-label="Languages Ashwin speaks">
              <div className="speaks-track">
                {[0, 1].map((k) => (
                  <div className="speaks-row" key={k} aria-hidden={k === 1}>
                    {ALL_LANGS.map((l) => (
                      <span key={l.name} title={l.name}>
                        {l.native}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="statement" id="statement">
          <div className="pin">
            <p id="stmt">
              Ashwin is named for the Ashwini Kumaras,
              <br /> the twin physicians of the gods.
              <br /> Two buttons, one device: Nasatya for the doctor,
              <br /> Dasra for the patient, so no one is lost in translation
            </p>
          </div>
        </section>

        <div className="below below-feat">
          <Features />
        </div>

        <section className="split" id="split">
          <div className="l">
            <p className="split-eyebrow">For patients who think in their mother tongue</p>
            <h2 id="h2">
              The history, in their words,
              <br />
              before they walk in
            </h2>
            <div id="row">
              <p className="lede">
                No relative filtering what the patient says. Embarrassing symptoms finally get said. Danger signs are
                flagged before the patient reaches the doctor.
              </p>
              <ul className="points">
                <li>
                  <span className="pt-ic" aria-hidden>
                    <svg viewBox="0 0 20 20"><path d="M10 2.5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0V5A2.5 2.5 0 0 1 10 2.5ZM5 9.5a5 5 0 0 0 10 0M10 14.5v3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                  </span>
                  <span>
                    <strong>Understands how people talk</strong>
                    “pet mein jalan”, “gaa gulono”, “thalai suthuthu”
                  </span>
                </li>
                <li>
                  <span className="pt-ic" aria-hidden>
                    <svg viewBox="0 0 20 20"><path d="M4 10.5 8 14.5 16 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <span>
                    <strong>Reads every answer back</strong>
                    “You said chest pain for 3 days. Is that right?”
                  </span>
                </li>
                <li>
                  <span className="pt-ic" aria-hidden>
                    <svg viewBox="0 0 20 20"><path d="M10 3 18 17H2Z M10 8.5v4 M10 14.6v.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <span>
                    <strong>Flags danger signs</strong>
                    Chest pain with sweating jumps the queue
                  </span>
                </li>
              </ul>
              <DemoBtn className="lg on-dark" label="Open the dashboard" href="/dashboard" />
            </div>
          </div>
          <div className="r">
            <div className="mock" aria-label="Example intake on the doctor's dashboard">
              <div className="mock-top">
                <span className="live" aria-hidden />
                Live at OPD desk 3
              </div>
              <div className="bubble cust" lang="ta">
                <span className="who">Patient · தமிழ்</span>
                நெஞ்சு வலிக்குது, மூணு நாளா… வியர்வை வருது
              </div>
              <div className="bubble shop">
                <span className="who">Doctor reads · English</span>
                My chest is hurting for three days… I am sweating
              </div>
              <div className="basket">
                {[
                  ["🫀", "Chest pain", "நெஞ்சு வலி → chest pain", "3 days"],
                  ["🌡️", "Severity", "ரொம்ப வலிக்குது", "Severe"],
                  ["💊", "Current medicines", "BP மாத்திரை", "BP tablet"],
                ].map(([ic, name, said, val]) => (
                  <div className="line" key={name}>
                    <span className="ic" aria-hidden>
                      {ic}
                    </span>
                    <span className="nm">
                      {name}
                      <small>{said}</small>
                    </span>
                    <span className="pr">{val}</span>
                  </div>
                ))}
                <div className="total">
                  <span>Kamala S., 68 F</span>
                  <strong>Ready</strong>
                </div>
                <div className="paid flag">
                  <svg className="tick" viewBox="0 0 16 16" aria-hidden>
                    <circle cx="8" cy="8" r="8" fill="#e0464c" />
                    <path d="M8 4.2v4.6M8 10.9v.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                  Red flag: chest pain with sweating
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="below">
          <Hardware />

          <section className="sec" id="product">
            <p className="eyebrow reveal">A visit with Ashwin</p>
            <h2 className="reveal">From the waiting room to the take-home slip, in four moments</h2>
            <ol className="steps">
              {STEPS.map((st, i) => (
                <li key={st.n} className="reveal" style={{ transitionDelay: `${i * 80}ms` }}>
                  <span className="n">{st.n}</span>
                  <h3>{st.title}</h3>
                  <p>{st.body}</p>
                  <span className="by">{st.by}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="sec" id="powered">
            <p className="eyebrow reveal">Under the hood</p>
            <h2 className="reveal">India&apos;s voice AI, wrapped in clinical guard-rails</h2>
            <div className="partners">
              {PARTNERS.map((p, i) => (
                <a
                  key={p.key}
                  href={p.href}
                  target={p.href.startsWith("http") ? "_blank" : undefined}
                  rel="noreferrer"
                  className={`partner ${p.key} reveal`}
                  style={{ transitionDelay: `${i * 90}ms` }}
                >
                  <span className="pt-head">
                    {p.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.logo} alt={p.name} className="pt-logo" />
                    ) : (
                      <span className="pt-name">{p.name}</span>
                    )}
                    <span className="pt-role">{p.role}</span>
                  </span>
                  <p className="pt-body">{p.body}</p>
                  <ul className="pt-uses">
                    {p.uses.map(([what, why]) => (
                      <li key={what}>
                        <strong>{what}</strong>
                        <span>{why}</span>
                      </li>
                    ))}
                  </ul>
                  <span className="pt-stat">
                    <b>{p.stat}</b>
                    <span>{p.statLabel}</span>
                    <svg viewBox="0 0 16 16" className="pt-go" aria-hidden>
                      <path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </a>
              ))}
            </div>
          </section>

          <section className="sec" id="languages">
            <p className="eyebrow reveal">Languages</p>
            <h2 className="reveal">The patient speaks one language. The doctor hears theirs.</h2>
            <ul className="langs">
              {ALL_LANGS.map((l, i) => (
                <li key={l.name} className="reveal" style={{ transitionDelay: `${i * 40}ms` }}>
                  <span className="g">{l.greet}</span>
                  <span className="nm">
                    {l.native}
                    {l.native !== l.name && <small>{l.name}</small>}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="sec" id="merchants">
            <p className="eyebrow reveal">For doctors</p>
            <h2 className="reveal">Built for the three-minute OPD consult</h2>
            <div className="cards">
              {MERCHANT.map((m, i) => (
                <div key={m.title} className="card reveal" style={{ transitionDelay: `${i * 70}ms` }}>
                  <h3>{m.title}</h3>
                  <p>{m.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="sec" id="security">
            <p className="eyebrow reveal">Privacy and safety</p>
            <h2 className="reveal">An interpreter and a scribe, never a diagnostician</h2>
            <div className="cards three">
              {TRUST.map((m, i) => (
                <div key={m.title} className="card reveal" style={{ transitionDelay: `${i * 70}ms` }}>
                  <h3>{m.title}</h3>
                  <p>{m.body}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="cta-band reveal" id="resources">
            <h2>Tap the orange button and tell Ashwin what hurts</h2>
            <p>Runs in the browser on a 7-inch desk display, a tablet, or a laptop with two keys for buttons.</p>
            <div className="cta-links">
              <DemoBtn className="lg" label="Try the device" />
              <Link href="/dashboard" className="ghost">
                Doctor dashboard
              </Link>
            </div>
          </section>

          <footer className="foot">
            <span>© 2026 Ashwin · Interprets and takes notes; does not diagnose.</span>
            <span className="built">
              <span>Built with</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brands/sarvam.svg" alt="Sarvam AI" className="b-sarvam" />
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}
