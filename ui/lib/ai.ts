import type { Decision, Results, Row } from "./types";

// How the rules reader and the AI reader relate for one position.
export type Agreement =
  | "agree"
  | "disagree"
  | "ai_missed"
  | "ai_extra"
  | "no_ai";

export function agreement(row: Row, withAi: boolean): Agreement {
  if (!withAi) return "no_ai";
  if (!row.llm) return "ai_missed"; // the AI returned nothing for this position
  if (!row.baseline) return "ai_extra"; // the AI named a position that is not in the document
  return row.flags.includes("menge_mismatch") ||
    row.flags.includes("einheit_mismatch")
    ? "disagree"
    : "agree";
}

// Where the final value of a row comes from.
export type Source = "you" | "ai" | "rules";

export function provenance(row: Row, decision?: Decision): Source {
  if (decision?.status === "edited") return "you";
  return row.llm ? "ai" : "rules";
}

export type Summary = {
  withAi: boolean;
  total: number;
  rules: number;
  ai: number;
  agree: number;
  disagree: number;
  aiMissed: number;
  aiExtra: number;
  flagged: number;
  signed: number; // flagged rows the reviewer has dealt with
};

export function summarize(
  results: Results,
  decisions: Record<string, Decision>,
): Summary {
  const withAi = results.stats.with_llm;
  const s: Summary = {
    withAi,
    total: results.rows.length,
    rules: 0,
    ai: 0,
    agree: 0,
    disagree: 0,
    aiMissed: 0,
    aiExtra: 0,
    flagged: 0,
    signed: 0,
  };
  for (const r of results.rows) {
    if (r.baseline) s.rules += 1;
    if (r.llm) s.ai += 1;
    const a = agreement(r, withAi);
    if (a === "agree") s.agree += 1;
    if (a === "disagree") s.disagree += 1;
    if (a === "ai_missed") s.aiMissed += 1;
    if (a === "ai_extra") s.aiExtra += 1;
    if (r.needs_review) {
      s.flagged += 1;
      if (decisions[r.position]) s.signed += 1;
    }
  }
  return s;
}

const nf = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });

export function reading(
  item: { menge: number | null; einheit: string | null } | null,
) {
  if (!item || (item.menge === null && item.einheit === null)) return "–";
  const m = item.menge === null ? "?" : nf.format(item.menge);
  return `${m} ${item.einheit ?? "?"}`;
}
