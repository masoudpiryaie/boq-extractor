export type Item = {
  position: string;
  kurztext: string;
  menge: number | null;
  einheit: string | null;
};

export type Row = {
  position: string;
  section: string;
  kurztext: string;
  menge: number | null;
  einheit: string | null;
  flags: string[];
  needs_review: boolean;
  source_text?: string;
  baseline: Item | null;
  llm: Item | null;
};

export type Results = {
  source: string;
  stats: {
    positions: number;
    needs_review: number;
    with_llm: boolean;
    flags: Record<string, number>;
  };
  rows: Row[];
};

export type Edit = { menge: number | null; einheit: string | null };
export type Decision = { status: "confirmed" | "edited"; edit: Edit };
