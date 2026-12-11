import type { Summary } from "@/lib/ai";

type Stop = {
  kind: "pdf" | "rules" | "ai" | "check" | "human";
  title: string;
  text: string;
  metric: string;
  off?: boolean;
};

// The extraction pipeline drawn as a line with stops. The AI stop is the one that stands out.
export default function Rail({
  summary,
  source,
}: {
  summary: Summary | null;
  source?: string;
}) {
  const s = summary;
  const stops: Stop[] = [
    {
      kind: "pdf",
      title: "PDF",
      text: s ? (source ?? "") : "Text is cleaned and split into positions",
      metric: s ? `${s.total} positions` : "",
    },
    {
      kind: "rules",
      title: "Rules reader",
      text: "Patterns and German number parsing",
      metric: s ? `${s.rules} read` : "",
    },
    {
      kind: "ai",
      title: "Gemini AI reader",
      text:
        s && !s.withAi
          ? "Not run for this file"
          : "Reads the same text as structured data",
      metric: s ? (s.withAi ? `${s.ai} read` : "off") : "",
      off: s ? !s.withAi : false,
    },
    {
      kind: "check",
      title: "Cross-check",
      text: s && !s.withAi ? "Needs both readers" : "Compares both answers",
      metric:
        s && s.withAi
          ? `${s.agree} agree, ${s.disagree + s.aiExtra + s.aiMissed} do not`
          : "",
      off: s ? !s.withAi : false,
    },
    {
      kind: "human",
      title: "Your review",
      text: "You decide every flagged row",
      metric: s ? `${s.signed} of ${s.flagged} done` : "",
    },
  ];
  return (
    <ol className="rail" aria-label="How a PDF becomes a checked table">
      {stops.map((p) => (
        <li
          key={p.kind}
          className={`stop stop-${p.kind}${p.off ? " stop-off" : ""}`}
        >
          <span className="dot" aria-hidden>
            {p.kind === "ai" ? "✦" : ""}
          </span>
          <h3>{p.title}</h3>
          <p>{p.text}</p>
          {p.metric && <strong className="metric">{p.metric}</strong>}
        </li>
      ))}
    </ol>
  );
}
