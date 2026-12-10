import type { Decision, Row } from "./types";

export type FinalRow = {
  position: string;
  section: string;
  kurztext: string;
  menge: number | null;
  einheit: string | null;
  review: "auto" | "confirmed" | "edited";
};

export function finalRows(
  rows: Row[],
  decisions: Record<string, Decision>,
): FinalRow[] {
  return rows.map((r) => {
    const d = decisions[r.position];
    return {
      position: r.position,
      section: r.section,
      kurztext: r.kurztext,
      menge: d ? d.edit.menge : r.menge,
      einheit: d ? d.edit.einheit : r.einheit,
      review: d ? d.status : "auto",
    };
  });
}

const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function toCsv(rows: FinalRow[]): string {
  const head = [
    "position",
    "section",
    "kurztext",
    "menge",
    "einheit",
    "review",
  ];
  return [
    head.join(","),
    ...rows.map((r) => head.map((h) => esc(r[h as keyof FinalRow])).join(",")),
  ].join("\n");
}

export function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
