"use client";

import { Home, LayoutDashboard, Menu, MonitorSmartphone, Stethoscope } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useDevicePreview } from "@/components/DeviceFrame";
import { Sheet } from "@/components/Sheet";
import { eyebrow, iconBtn } from "@/components/ui";
import { WifiMenuItem } from "@/components/wifi/WifiMenuItem";
import { WifiSheet } from "@/components/wifi/WifiSheet";
import { api } from "@/lib/api";
import type { Status } from "@/lib/types";

const NAV = [
  { href: "/device", label: "Desk device", hint: "Nasatya + Dasra, push to talk", icon: Stethoscope },
  { href: "/dashboard", label: "Doctor dashboard", hint: "Queue, intake, transcript, Rx", icon: LayoutDashboard },
  { href: "/", label: "About Ashwin", hint: "The product page", icon: Home },
];

/** Two speech bubbles facing each other: doctor (Nasatya, blue) and patient (Dasra, orange). */
export function Mark({ className = "size-[26px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 26 26" className={`${className} shrink-0`} aria-hidden>
      <circle cx="13" cy="13" r="13" fill="#0b1d3a" />
      <path d="M5.2 9.4a3 3 0 0 1 3-3h3.1a2.4 2.4 0 0 1 2.4 2.4v3.4a2.4 2.4 0 0 1-2.4 2.4H9.4l-2.6 2.2v-2.3a2.6 2.6 0 0 1-1.6-2.4z" fill="#2f6fe4" />
      <path d="M20.8 13.8a3 3 0 0 0-3-3h-3.1a2.4 2.4 0 0 0-2.4 2.4v3.4a2.4 2.4 0 0 0 2.4 2.4h1.9l2.6 2.2v-2.3a2.6 2.6 0 0 0 1.6-2.4z" fill="#f2780c" />
      <circle cx="13" cy="13" r="1.2" fill="#fff" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-[9px] text-ink" aria-label="Ashwin" role="img">
      <Mark />
      {!compact && (
        <span className="text-[19px] font-medium leading-none tracking-[-0.025em]" aria-hidden>
          Ashwin
        </span>
      )}
    </div>
  );
}

/** The one bar every app screen shares. Pages put their stage in `center` and quick actions in `actions`. */
export function TopBar({ center, actions }: { center?: React.ReactNode; actions?: React.ReactNode }) {
  const [menu, setMenu] = useState(false);
  const [wifi, setWifi] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    api
      .status()
      .then((s) => {
        setStatus(s);
        setOffline(false);
      })
      .catch(() => setOffline(true));
  }, []);

  return (
    <>
      <header className="relative z-20 mx-4 mt-3 flex h-[56px] shrink-0 items-center gap-3 rounded-full bg-white/30 pl-5 pr-2 shadow-[inset_0_0_0_1px_rgba(255,255,255,.55),0_8px_24px_-20px_rgba(11,29,58,.25)] backdrop-blur-md">
        <Link href="/" aria-label="Ashwin home">
          <Logo />
        </Link>
        <div className="flex min-w-0 flex-1 items-center justify-center">{center}</div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          <button onClick={() => setMenu(true)} className={iconBtn} aria-label="Menu">
            <Menu className="size-5" />
            {offline && <span className="absolute right-2 top-2 size-2 rounded-full bg-bad ring-2 ring-surface" />}
          </button>
        </div>
      </header>
      <MenuSheet
        open={menu}
        onClose={() => setMenu(false)}
        onOpenWifi={() => {
          setMenu(false);
          setWifi(true);
        }}
        status={status}
        offline={offline}
      />
      <WifiSheet open={wifi} onClose={() => setWifi(false)} />
    </>
  );
}

function MenuSheet({
  open,
  onClose,
  onOpenWifi,
  status,
  offline,
}: {
  open: boolean;
  onClose: () => void;
  onOpenWifi: () => void;
  status: Status | null;
  offline: boolean;
}) {
  const pathname = usePathname();
  const [preview, setPreview] = useDevicePreview();

  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="right"
      width={380}
      title={
        <span className="flex items-center gap-3">
          <Mark className="size-10" />
          <span className="min-w-0">
            <span className="block truncate text-base font-medium leading-tight">{status?.clinic.name ?? "OPD desk"}</span>
            <span className="block text-xs font-normal text-muted">{status?.clinic.doctor ?? "Doctor"}</span>
          </span>
        </span>
      }
    >
      <nav className="mt-2 space-y-1.5">
        {NAV.map(({ href, label, hint, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={onClose}
              className={`press flex min-h-14 items-center gap-3 rounded-2xl px-4 ${
                active ? "bg-ink text-white" : "bg-surface-2 text-foreground active:bg-surface-3"
              }`}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              <span className="flex-1">
                <span className="block text-[15px] font-medium leading-tight">{label}</span>
                <span className={`block text-xs ${active ? "text-white/65" : "text-muted"}`}>{hint}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <p className={`${eyebrow} mb-2 mt-6`}>Display</p>
      <button
        onClick={() => setPreview(!preview)}
        className="press flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 text-left active:bg-surface-3"
      >
        <MonitorSmartphone className="size-5 text-accent" aria-hidden />
        <span className="flex-1">
          <span className="block text-[15px] font-medium leading-tight">7-inch device frame</span>
          <span className="block text-xs text-muted">Desktop mockup at 1024 × 600 (default on)</span>
        </span>
        <span className={`h-7 w-12 shrink-0 rounded-full p-1 transition ${preview ? "bg-ink" : "bg-surface-3"}`}>
          <span className={`block size-5 rounded-full bg-white shadow transition ${preview ? "translate-x-5" : ""}`} />
        </span>
      </button>

      <WifiMenuItem onOpen={onOpenWifi} />

      <p className={`${eyebrow} mb-2 mt-6`}>Services</p>
      <div className="space-y-2.5 rounded-2xl bg-surface-2 p-4">
        {offline ? (
          <p className="text-sm text-bad">Backend not reachable on :8000</p>
        ) : (
          <>
            <Dot on={!!status?.integrations.sarvam} label="Sarvam voice (Saaras · Bulbul)" off="Off · type in dev box" />
            <Dot on={!!status?.integrations.llm} label={`AI brain (${status?.integrations.llm_model ?? "sarvam-105b"})`} off="Rules" />
          </>
        )}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        Ashwin interprets and takes notes. It never diagnoses. Patient audio is processed and discarded.
      </p>
    </Sheet>
  );
}

function Dot({ on, label, off }: { on: boolean; label: string; off: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-foreground">{label}</span>
      <span className={`flex shrink-0 items-center gap-1.5 ${on ? "text-good" : "text-muted"}`}>
        <span className={`size-2 rounded-full ${on ? "bg-good" : "bg-subtle"}`} />
        {on ? "Live" : off}
      </span>
    </div>
  );
}
