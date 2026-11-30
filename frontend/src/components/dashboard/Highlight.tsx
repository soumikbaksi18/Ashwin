/** Text with the low-confidence phrases underlined in amber. */
export function Highlight({ text, spans }: { text: string; spans: string[] }) {
  const clean = spans.map((s) => s.trim()).filter((s) => s.length > 1);
  if (!clean.length) return <>{text}</>;
  // The whole line was unclear
  if (clean.some((s) => s.toLowerCase() === text.trim().toLowerCase())) return <span className="lowconf">{text}</span>;
  const escaped = clean.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "gi"));
  return (
    <>
      {parts.map((p, i) =>
        clean.some((s) => s.toLowerCase() === p.toLowerCase()) ? (
          <span key={i} className="lowconf">
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
