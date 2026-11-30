"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import "./features.css";

/** Colloquial symptom phrases in the lexicon, per language. Ascending, so the tallest bar lands last. */
const STOCK = [
  { label: "MARATHI", n: 11 },
  { label: "TELUGU", n: 12 },
  { label: "TAMIL", n: 32 },
  { label: "BENGALI", n: 34 },
  { label: "HINDI", n: 44 },
];
const MAX = 44;

/** What pops up on the doctor's dashboard, in turn. */
const TOASTS = [
  { t: "Red flag: chest pain + sweating", s: "Kamala S., 68 · moved to the top", time: "10:34 AM", ic: "alert" },
  { t: "Intake ready", s: "Anwar H. · 6 of 6 answers confirmed", time: "10:36 AM", ic: "tick" },
  { t: "New patient at the desk", s: "Speaks বাংলা · consent given", time: "10:41 AM", ic: "bag" },
] as const;

function ToastIcon({ kind }: { kind: (typeof TOASTS)[number]["ic"] }) {
  return (
    <svg className="f-toast-ic" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#0d0d0d" />
      {kind === "bag" && (
        <>
          <path d="M7.5 9.5h9l-.8 7.2a1.4 1.4 0 0 1-1.4 1.3H9.7a1.4 1.4 0 0 1-1.4-1.3Z" fill="#fff" />
          <path d="M9.6 9.5V8.6a2.4 2.4 0 0 1 4.8 0v.9" fill="none" stroke="#fff" strokeWidth="1.4" />
        </>
      )}
      {kind === "tick" && <path d="m7.6 12.3 3 3 5.8-6.1" fill="none" stroke="#2fe0d0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
      {kind === "alert" && (
        <>
          <path d="M12 7v6" stroke="#ffb020" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="16.6" r="1.3" fill="#ffb020" />
        </>
      )}
    </svg>
  );
}

function Open({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="f-open">
      {label}
      <svg viewBox="0 0 12 12" aria-hidden>
        <path d="M3.5 8.5 8.5 3.5M4.5 3.5h4v4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

const Dots = () => (
  <div className="f-bar">
    <i />
    <i />
    <i />
  </div>
);

/**
 * Feature mosaic: five panels, one per part of the product.
 * Plays a one-shot entrance the first time it scrolls into view, then drops back to static styles.
 */
export function Features() {
  const ref = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState(0);
  const [live, setLive] = useState(false);

  // ambient loops run only while the mosaic is on screen
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => {
      setLive(e.isIntersecting);
      el.classList.toggle("f-live", e.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setToast((i) => (i + 1) % TOASTS.length), 3200);
    return () => clearInterval(id);
  }, [live]);
  const T = TOASTS[toast];

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.add("f-static");
      return;
    }
    let done = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        // already on screen when the page loaded (e.g. a reload mid-page): leave it as is
        if (e.boundingClientRect.top < window.innerHeight * 0.5) return el.classList.add("f-static");
        el.classList.add("f-run");
        done = window.setTimeout(() => {
          el.classList.remove("f-run");
          el.classList.add("f-static");
        }, 1850);
      },
      // start a little before the cards reach the viewport, so nobody sees them pop
      { rootMargin: "0px 0px 20% 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(done);
    };
  }, []);

  return (
    <section className="f-wrap" id="features" aria-label="What Ashwin does">
      <div className="f-head">
        <p className="eyebrow">Everything at the OPD desk</p>
        <h2>One interpreter, three moments of every visit</h2>
      </div>

      <div className="f-stage" ref={ref} role="group" aria-label="Product feature overview">
        {/* ------------------------------------------------ doctor: dashboard toast */}
        <article className="f-card f-notif" aria-label="Doctor dashboard">
          <Open href="/dashboard" label="Dashboard" />
          <div className="f-toast-wrap">
            <div className="f-toast-ledge" />
            <div className="f-toast" key={toast} aria-live="polite">
              <ToastIcon kind={T.ic} />
              <div className="f-toast-txt">
                <p className="t">{T.t}</p>
                <p className="s">{T.s}</p>
              </div>
              <span className="f-time">{T.time}</span>
            </div>
          </div>
        </article>

        {/* ------------------------------------------------ languages */}
        <article className="f-card f-connect" aria-label="Languages">
          <h2>
            Speak your
            <br />
            language.
          </h2>
          <p className="f-sub">Detected from the first sentence, confirmed by voice</p>
          <div className="f-chips">
            <div className="f-row r1">
              <span className="f-chip" lang="hi" style={{ "--i": 0 } as React.CSSProperties}>हिन्दी</span>
              <span className="f-chip" lang="ta" style={{ "--i": 1 } as React.CSSProperties}>தமிழ்</span>
            </div>
            <div className="f-row r2">
              <span className="f-chip" lang="mr" style={{ "--i": 2 } as React.CSSProperties}>मराठी</span>
              <span className="f-chip" lang="te" style={{ "--i": 3 } as React.CSSProperties}>తెలుగు</span>
            </div>
            <div className="f-row r3">
              <span className="f-chip" lang="bn" style={{ "--i": 4 } as React.CSSProperties}>বাংলা</span>
              <span className="f-chip" lang="ml" style={{ "--i": 5 } as React.CSSProperties}>മലയാളം</span>
            </div>
          </div>
          <span className="f-chip f-chip-tilt" lang="pa">ਪੰਜਾਬੀ</span>
        </article>

        {/* ------------------------------------------------ device: hero */}
        <article className="f-card f-automate" aria-label="Desk device">
          <Open href="/device" label="Device" />
          <div className="f-copy">
            <h2>
              <span className="g">Speak</span> in your own tongue.
              <br />
              The doctor reads English.
            </h2>
            <p className="f-sub">The intake note is ready before the patient walks in.</p>
          </div>

          <div className="f-illo" aria-hidden>
            <div className="f-win f-win-back">
              <Dots />
              <div className="f-body">
                <div className="f-strip" />
                <div className="f-lines">
                  <b>Intake</b>
                  <i style={{ width: "72%" }} />
                  <i style={{ width: "58%" }} />
                  <i style={{ width: "66%" }} />
                </div>
              </div>
            </div>
            <div className="f-win f-win-front">
              <Dots />
              <div className="f-body">
                <div className="f-strip" />
                <div className="f-counter">
                  <span className="f-orb" />
                  <div className="f-basket">
                    <p style={{ "--i": 0 } as React.CSSProperties}>
                      <span>Chest pain</span>
                      <span>3 days</span>
                    </p>
                    <p style={{ "--i": 1 } as React.CSSProperties}>
                      <span>Severity</span>
                      <span>Severe</span>
                    </p>
                    <p style={{ "--i": 2 } as React.CSSProperties}>
                      <span>Sweating</span>
                      <span>Red flag</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="f-pill-wf">
              <span className="tick">
                <svg viewBox="0 0 20 20">
                  <path d="m6 10.3 2.6 2.6L14 7.4" fill="none" stroke="#161616" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              Read-back confirmed
            </div>

            <div className="f-pill-ai">
              <div className="sk">
                <i />
                <i style={{ width: "70%" }} />
              </div>
              <svg viewBox="0 0 24 24">
                <path d="M7 3.5 8.2 6.8 11.5 8 8.2 9.2 7 12.5 5.8 9.2 2.5 8l3.3-1.2Z" fill="#eff4e6" stroke="#4f7433" strokeWidth="1.6" strokeLinejoin="round" />
                <path d="M15.5 8.5 17.3 13.2 22 15l-4.7 1.8L15.5 21.5l-1.8-4.7L9 15l4.7-1.8Z" fill="#eff4e6" stroke="#4f7433" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
            </div>

            <svg className="f-cursor" viewBox="0 0 24 28">
              <path d="M3 2.5v19.2l5-4.6 3.3 7.6 3.4-1.5-3.3-7.4h6.9Z" fill="#fff" stroke="#2b2b2b" strokeWidth="1.3" strokeLinejoin="round" />
            </svg>
          </div>
        </article>

        {/* ------------------------------------------------ lexicon */}
        <article className="f-card f-insights" aria-label="Colloquial symptom lexicon">
          <Open href="/dashboard" label="Dashboard" />
          <span className="f-tag">Symptom lexicon</span>
          <h2>133 phrases</h2>
          <p className="f-sub">“pet mein jalan” → epigastric burning</p>
          <div
            className="f-chart"
            role="img"
            aria-label="Colloquial phrases per language: Marathi 11, Telugu 12, Tamil 32, Bengali 34, Hindi 44"
          >
            {STOCK.map((d, i) => (
              <div className="f-col" key={d.label}>
                <div className={`f-q ${i === STOCK.length - 1 ? "hot" : ""}`} style={{ height: `calc(${(265 * d.n) / MAX} * var(--u))` }}>
                  {d.n}
                </div>
                <span className="f-day">{d.label}</span>
              </div>
            ))}
          </div>
        </article>

        {/* ------------------------------------------------ prescription */}
        <article className="f-card f-search" aria-label="Prescription read-back">
          <h2>
            The prescription, read back
            <br />
            twice, in their language
          </h2>
          <div className="f-bar-search">
            <span className="f-mag">
              <span className="f-scan" aria-hidden />
              <svg viewBox="0 0 24 24" aria-hidden>
                <path
                  d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 18h2v2h-2zM18 14h2v2h-2z"
                  fill="none"
                  stroke="#121212"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="f-ph">Pantoprazole 40 mg · once daily · 14 days</span>
            <span className="f-paid">
              <span className="f-paid-wait" aria-hidden>
                <span className="f-spin" />
                Reading
              </span>
              <span className="f-paid-done">
                <span className="sig-dot" aria-hidden />
                Heard
              </span>
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
