"use client";

import { useEffect, useMemo, useState } from "react";
import { download, finalRows, toCsv } from "@/lib/export";
import type { Decision, Edit, Results, Row } from "@/lib/types";

const fmt = (m: number | null, u: string | null) =>
  m === null && u === null ? "–" : `${m ?? "?"} ${u ?? "?"}`;

export default function Page() {
  const [data, setData] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlyFlagged, setOnlyFlagged] = useState(true);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const storageKey = data ? `boq-review:${data.source}` : null;

  useEffect(() => {
    fetch("/results.json")
      .then((r) =>
        r.ok
          ? r.json()
          : Promise.reject(new Error(`results.json: HTTP ${r.status}`)),
      )
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setDecisions(JSON.parse(saved));
    } catch {
      /* storage unavailable: review state stays in memory */
    }
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(decisions));
    } catch {
      /* ignore */
    }
  }, [decisions, storageKey]);

  const rows = useMemo(
    () => (data?.rows ?? []).filter((r) => !onlyFlagged || r.needs_review),
    [data, onlyFlagged],
  );

  if (error)
    return (
      <main>
        <h1>BoQ review</h1>
        <p>{error}</p>
        <p className="muted">
          Copy out/results.json to ui/public/results.json first.
        </p>
      </main>
    );
  if (!data)
    return (
      <main>
        <p className="muted">Loading…</p>
      </main>
    );

  const reviewedFlagged = data.rows.filter(
    (r) => r.needs_review && decisions[r.position],
  ).length;
  const decide = (row: Row, status: Decision["status"], edit: Edit) =>
    setDecisions((d) => ({ ...d, [row.position]: { status, edit } }));
  const undo = (pos: string) =>
    setDecisions((d) => {
      const { [pos]: _, ...rest } = d;
      return rest;
    });

  return (
    <main>
      <h1>BoQ review — {data.source}</h1>
      <p className="muted">
        {data.stats.positions} positions · {data.stats.needs_review} flagged ·{" "}
        {reviewedFlagged} of those reviewed
        {data.stats.with_llm ? " · baseline + LLM" : " · baseline only"}
      </p>
      <div className="bar">
        <label>
          <input
            type="checkbox"
            checked={onlyFlagged}
            onChange={(e) => setOnlyFlagged(e.target.checked)}
          />{" "}
          only rows needing review
        </label>
        <button
          onClick={() =>
            download(
              "boq-reviewed.csv",
              toCsv(finalRows(data.rows, decisions)),
              "text/csv",
            )
          }
        >
          Export CSV
        </button>
        <button
          className="primary"
          onClick={() =>
            download(
              "boq-reviewed.json",
              JSON.stringify(finalRows(data.rows, decisions), null, 2),
              "application/json",
            )
          }
        >
          Export JSON
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Position</th>
            <th>Text</th>
            <th>Menge</th>
            <th>ME</th>
            <th>Why flagged</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <RowView
              key={r.position}
              row={r}
              decision={decisions[r.position]}
              onDecide={decide}
              onUndo={undo}
            />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="muted">Nothing to review.</p>}
    </main>
  );
}

function RowView({
  row,
  decision,
  onDecide,
  onUndo,
}: {
  row: Row;
  decision?: Decision;
  onDecide: (row: Row, s: Decision["status"], e: Edit) => void;
  onUndo: (pos: string) => void;
}) {
  const current: Edit = decision?.edit ?? {
    menge: row.menge,
    einheit: row.einheit,
  };
  const [menge, setMenge] = useState(
    current.menge === null ? "" : String(current.menge),
  );
  const [einheit, setEinheit] = useState(current.einheit ?? "");

  const parsed = (): Edit => ({
    menge: menge.trim() === "" ? null : Number(menge.replace(",", ".")),
    einheit: einheit.trim() === "" ? null : einheit.trim(),
  });
  const changed = () => {
    const p = parsed();
    return p.menge !== row.menge || p.einheit !== row.einheit;
  };
  const cls = decision ? decision.status : row.needs_review ? "flagged" : "";

  return (
    <tr className={cls}>
      <td className="pos">
        {row.position}
        <div className="muted">{row.section}</div>
      </td>
      <td>{row.kurztext}</td>
      <td>
        <input
          className="num"
          value={menge}
          onChange={(e) => setMenge(e.target.value)}
          inputMode="decimal"
        />
      </td>
      <td>
        <input
          className="unit"
          value={einheit}
          onChange={(e) => setEinheit(e.target.value)}
        />
      </td>
      <td>
        {row.flags.map((f) => (
          <span key={f} className="chip">
            {f}
          </span>
        ))}
        {row.baseline && row.llm && (
          <div className="diff">
            regex: {fmt(row.baseline.menge, row.baseline.einheit)} · LLM:{" "}
            {fmt(row.llm.menge, row.llm.einheit)}
          </div>
        )}
      </td>
      <td>
        {decision ? (
          <button onClick={() => onUndo(row.position)}>Undo</button>
        ) : (
          <button
            onClick={() =>
              onDecide(row, changed() ? "edited" : "confirmed", parsed())
            }
          >
            {changed() ? "Save edit" : "Confirm"}
          </button>
        )}
      </td>
    </tr>
  );
}
