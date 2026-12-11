"use client";

import { useState } from "react";
import { agreement, provenance, reading } from "@/lib/ai";
import { flagHint, flagLabel } from "@/lib/flags";
import type { Decision, Edit, Row } from "@/lib/types";

// Marks quantity lines like "120,5 m3 ......... ........." inside the original text.
function SourceText({ text }: { text: string }) {
  const parts = text.split(/(^.*\d\s+\S+\s+\.{5,}.*$)/m);
  return (
    <pre className="source">
      {parts.map((p, i) =>
        i % 2 === 1 ? <mark key={i}>{p}</mark> : <span key={i}>{p}</span>,
      )}
    </pre>
  );
}

const FROM = {
  ai: "from the AI ✦",
  rules: "from the rules reader",
  you: "edited by you",
} as const;

export default function Ledger({
  rows,
  decisions,
  withAi,
  onDecide,
  onUndo,
  sourceKey,
}: {
  rows: Row[];
  decisions: Record<string, Decision>;
  withAi: boolean;
  onDecide: (row: Row, status: Decision["status"], edit: Edit) => void;
  onUndo: (position: string) => void;
  sourceKey: string;
}) {
  return (
    <div className="ledger-wrap">
      <table className="ledger">
        <thead>
          <tr>
            <th className="col-pos">Position</th>
            <th>Description</th>
            <th className="col-reader col-rules">Rules reader</th>
            <th
              className={
                withAi ? "col-reader col-ai" : "col-reader col-ai col-ai-off"
              }
            >
              <span aria-hidden>✦</span> Gemini AI {withAi ? "" : "(not run)"}
            </th>
            <th className="col-final">Final value</th>
            <th className="col-act">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <LedgerRow
              key={`${sourceKey}:${r.position}`}
              row={r}
              decision={decisions[r.position]}
              withAi={withAi}
              onDecide={onDecide}
              onUndo={onUndo}
            />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="empty">
          No positions match these filters. Clear the search or pick another
          filter.
        </p>
      )}
    </div>
  );
}

function LedgerRow({
  row,
  decision,
  withAi,
  onDecide,
  onUndo,
}: {
  row: Row;
  decision?: Decision;
  withAi: boolean;
  onDecide: (row: Row, status: Decision["status"], edit: Edit) => void;
  onUndo: (position: string) => void;
}) {
  const current: Edit = decision?.edit ?? {
    menge: row.menge,
    einheit: row.einheit,
  };
  const [menge, setMenge] = useState(
    current.menge === null ? "" : String(current.menge),
  );
  const [einheit, setEinheit] = useState(current.einheit ?? "");
  const [open, setOpen] = useState(false);

  const num = menge.trim() === "" ? null : Number(menge.replace(",", "."));
  const invalid = num !== null && Number.isNaN(num);
  const edit: Edit = {
    menge: invalid ? null : num,
    einheit: einheit.trim() === "" ? null : einheit.trim(),
  };
  const changed = edit.menge !== row.menge || edit.einheit !== row.einheit;

  const agree = agreement(row, withAi);
  const from = provenance(row, decision);
  const stateClass = decision
    ? `is-${decision.status}`
    : row.needs_review
      ? "is-flagged"
      : "";

  return (
    <>
      <tr className={`${stateClass} agree-${agree}`}>
        <td className="col-pos">
          <span className="posnum">{row.position}</span>
          <span className="sect">{row.section}</span>
        </td>
        <td>
          <div>{row.kurztext}</div>
          <div className="chips">
            {row.flags.map((f) => (
              <span key={f} className="chip" title={flagHint(f)}>
                {flagLabel(f)}
              </span>
            ))}
            {row.source_text && (
              <button
                className="link"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
              >
                {open ? "Hide original text" : "Show original text"}
              </button>
            )}
          </div>
        </td>
        <td className="col-reader col-rules">
          <span className="reading">{reading(row.baseline)}</span>
        </td>
        <td className="col-reader col-ai">
          {withAi ? (
            <>
              <span className="reading">{reading(row.llm)}</span>
              {agree === "agree" && (
                <span className="verdict v-agree">agrees</span>
              )}
              {agree === "disagree" && (
                <span className="verdict v-differ">differs</span>
              )}
              {agree === "ai_missed" && (
                <span className="verdict v-differ">skipped</span>
              )}
              {agree === "ai_extra" && (
                <span className="verdict v-differ">not in document</span>
              )}
            </>
          ) : (
            <span className="reading muted">–</span>
          )}
        </td>
        <td className="col-final">
          <div className="final-inputs">
            <input
              className={invalid ? "num bad" : "num"}
              aria-label={`Quantity for ${row.position}`}
              value={menge}
              onChange={(e) => setMenge(e.target.value)}
              inputMode="decimal"
            />
            <input
              className="unit"
              aria-label={`Unit for ${row.position}`}
              value={einheit}
              onChange={(e) => setEinheit(e.target.value)}
            />
          </div>
          <span className={`from from-${from}`}>{FROM[from]}</span>
        </td>
        <td className="col-act">
          {decision ? (
            <>
              <span className="stamp">
                {decision.status === "edited" ? "Edited" : "Checked"}
              </span>
              <button className="quiet" onClick={() => onUndo(row.position)}>
                Undo
              </button>
            </>
          ) : (
            <button
              className={row.needs_review ? "primary" : ""}
              disabled={invalid}
              onClick={() =>
                onDecide(row, changed ? "edited" : "confirmed", edit)
              }
            >
              {changed ? "Save edit" : "Sign off"}
            </button>
          )}
        </td>
      </tr>
      {open && row.source_text && (
        <tr className="detail">
          <td colSpan={6}>
            <div className="detail-grid">
              <div>
                <h4>Original text</h4>
                <SourceText text={row.source_text} />
              </div>
              <div>
                <h4>What each reader made of it</h4>
                <dl className="readers">
                  <dt>Rules reader</dt>
                  <dd>
                    {row.baseline
                      ? `${row.baseline.kurztext} · ${reading(row.baseline)}`
                      : "–"}
                  </dd>
                  <dt className="ai-label">✦ Gemini AI</dt>
                  <dd>
                    {!withAi
                      ? "Not run for this file."
                      : row.llm
                        ? `${row.llm.kurztext} · ${reading(row.llm)}`
                        : "Returned nothing for this position."}
                  </dd>
                </dl>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
