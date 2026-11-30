"use client";

import { Mic, Pause } from "lucide-react";

/**
 * One of the twin buttons. Tap once and talk: Ashwin hears when you stop, answers, and opens
 * the next person's mic by itself. Tap the lit (listening) button to pause. The button tells
 * Ashwin who is speaking and in which language, so it never has to guess in a crowded OPD.
 */
export function PushToTalk({
  who,
  listening,
  next,
  disabled,
  name,
  role,
  hint,
  keyHint,
  size = 208,
  onTap,
}: {
  who: "doctor" | "patient";
  /** this person's mic is open */
  listening: boolean;
  /** hands-free: this person speaks next */
  next?: boolean;
  disabled?: boolean;
  /** Nasatya / Dasra */
  name: string;
  /** Doctor / Patient */
  role: string;
  /** "Tap and speak" / "Listening…", in the speaker's language */
  hint: string;
  keyHint?: string;
  size?: number;
  onTap: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4">
      <button
        type="button"
        className="ptt grid place-items-center"
        data-who={who}
        data-held={listening}
        data-next={!!next}
        disabled={disabled}
        style={{ width: size, height: size }}
        aria-label={`${name}: ${role}. ${listening ? "Listening. Tap to pause." : "Tap to talk."}`}
        aria-pressed={listening}
        onPointerDown={(e) => {
          // React on press, not release: it feels instant, like a real arcade button
          if (e.button !== 0) return;
          e.preventDefault();
          onTap();
        }}
        onKeyDown={(e) => {
          // D / P / Space are handled page-wide; Enter on a focused button still works
          if (e.key === "Enter") {
            e.preventDefault();
            onTap();
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="flex flex-col items-center gap-1.5">
          {listening ? (
            <Pause className="size-10" strokeWidth={2.2} aria-hidden />
          ) : (
            <Mic className="size-10" strokeWidth={2.2} aria-hidden />
          )}
          <span className="text-[22px] font-semibold leading-none tracking-[-0.01em]">{name}</span>
          <span className="text-sm font-medium text-white/85">{role}</span>
        </span>
      </button>
      <p className="flex items-center gap-2 text-[15px] font-medium text-foreground">
        {hint}
        {keyHint && (
          <kbd className="rounded-md bg-white/70 px-1.5 py-0.5 font-mono text-[11px] text-muted shadow-[inset_0_0_0_1px_var(--line)]">
            {keyHint}
          </kbd>
        )}
      </p>
    </div>
  );
}
