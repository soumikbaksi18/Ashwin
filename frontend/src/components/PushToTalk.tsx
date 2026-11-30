"use client";

import { Mic } from "lucide-react";

/**
 * One of the twin buttons. Hold to talk, release to send: the button pressed tells Ashwin
 * who is speaking and in which language, so it never has to guess in a crowded OPD.
 */
export function PushToTalk({
  who,
  held,
  disabled,
  name,
  role,
  hint,
  keyHint,
  size = 208,
  onStart,
  onStop,
}: {
  who: "doctor" | "patient";
  held: boolean;
  disabled?: boolean;
  /** Nasatya / Dasra */
  name: string;
  /** Doctor / Patient */
  role: string;
  /** "Hold and speak", in the speaker's language */
  hint: string;
  keyHint?: string;
  size?: number;
  onStart: () => void;
  onStop: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4">
      <button
        type="button"
        className="ptt grid place-items-center"
        data-who={who}
        data-held={held}
        disabled={disabled}
        style={{ width: size, height: size }}
        aria-label={`${name}: ${role}. Hold to talk.`}
        aria-pressed={held}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          onStart();
        }}
        onPointerUp={onStop}
        onPointerCancel={onStop}
        onLostPointerCapture={onStop}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="flex flex-col items-center gap-1.5">
          <Mic className="size-10" strokeWidth={2.2} aria-hidden />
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
