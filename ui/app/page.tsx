"use client";

import { useEffect, useMemo, useState } from "react";
import { download, finalRows, toCsv } from "@/lib/export";
import { flagHint, flagLabel } from "@/lib/flags";
import PdfUpload from "./PdfUpload";
import type { Decision, Edit, Results, Row } from "@/lib/types";

const fmt = (m: number | null, u: string | null) =>
  m === null && u === null ? "–" : `${m ?? "?"} ${u ?? "?"}`;

function parseResults(text: string): Results {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.rows) || !data.stats) {
    throw new Error("This does not look like a results.json from boq.run");
  }
  return data as Results;
}

export default function Page() {
  const [data, setData] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [onlyFlagged, setOnlyFlagged] = useState(true);
  const [query, setQuery] = useState("");
  const [flag, setFlag] = useState("");
  const [section, setSection] = useState("");
  const storageKey = data ? `boq-review:${data.source}` : null;

  // Try the default file once; if it is missing, the user can pick a file instead.
  useEffect(() => {
    fetch("/results.json")
      .then((r) =>
        r.ok
          ? r.text()
          : Promise.reject(new Error(`results.json: HTTP ${r.status}`)),
      )
      .then((t) => setData(parseResults(t)))
      .catch(() => {
        /* no default results.json*/
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = localStorage.getItem(storageKey);
      setDecisions(saved ? JSON.parse(saved) : {});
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

  const sections = useMemo(
    () =>
      [...new Set((data?.rows ?? []).map((r) => r.section))].filter(Boolean),
    [data],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.rows ?? []).filter(
      (r) =>
        (!onlyFlagged || r.needs_review) &&
        (!flag || r.flags.includes(flag)) &&
        (!section || r.section === section) &&
        (!q ||
          r.position.toLowerCase().includes(q) ||
          r.kurztext.toLowerCase().includes(q)),
    );
  }, [data, onlyFlagged, flag, section, query]);

  function accept(results: Results) {
    setData(results);
    setError(null);
    setFlag("");
    setSection("");
    setQuery("");
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      accept(parseResults(await file.text()));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  if (loading)
    return (
      <main>
        <p className="muted">Loading…</p>
      </main>
    );

  if (!data)
    return (
      <main>
        <h1>BoQ review</h1>
        <p>Upload a Leistungsverzeichnis (PDF) to extract its positions.</p>
        <PdfUpload
          onStart={() => setError(null)}
          onData={accept}
          onError={setError}
        />
        {error && (
          <p className="error">{error} The previous result is still shown.</p>
        )}
        <p className="muted">
          Or open a results file created with <code>python -m boq.run</code>:
        </p>
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </main>
    );

  const flaggedTotal = data.rows.filter((r) => r.needs_review).length;
  const reviewedFlagged = data.rows.filter(
    (r) => r.needs_review && decisions[r.position],
  ).length;
  const pct = flaggedTotal
    ? Math.round((reviewedFlagged / flaggedTotal) * 100)
    : 100;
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
        {data.stats.positions} positions · {flaggedTotal} flagged ·{" "}
        {data.stats.with_llm ? "baseline + LLM" : "baseline only"}
      </p>
      <div className="progress" title={`${reviewedFlagged} of ${flaggedTotal}`}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="muted">
        Reviewed {reviewedFlagged} of {flaggedTotal} flagged positions ({pct}%)
      </p>

      <div className="bar">
        <input
          className="search"
          placeholder="Search number or text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select value={flag} onChange={(e) => setFlag(e.target.value)}>
          <option value="">All reasons</option>
          {Object.entries(data.stats.flags).map(([f, n]) => (
            <option key={f} value={f}>
              {flagLabel(f)} ({n})
            </option>
          ))}
        </select>
        <select value={section} onChange={(e) => setSection(e.target.value)}>
          <option value="">All sections</option>
          {sections.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={onlyFlagged}
            onChange={(e) => setOnlyFlagged(e.target.checked)}
          />{" "}
          only rows needing review
        </label>
      </div>
      <div className="bar">
        <PdfUpload
          onStart={() => setError(null)}
          onData={accept}
          onError={setError}
          label="Upload another PDF"
        />
        <label className="filebtn">
          Open results.json
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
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
        <span className="muted">
          Showing {rows.length} of {data.rows.length}
        </span>
      </div>
      {error && <p className="error">{error}</p>}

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
              key={`${data.source}:${r.position}`}
              row={r}
              decision={decisions[r.position]}
              onDecide={decide}
              onUndo={undo}
            />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="muted">Nothing to show.</p>}
    </main>
  );
}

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
  const [open, setOpen] = useState(false);

  const parsed = (): Edit => {
    const n = menge.trim() === "" ? null : Number(menge.replace(",", "."));
    return {
      menge: n !== null && Number.isNaN(n) ? null : n,
      einheit: einheit.trim() === "" ? null : einheit.trim(),
    };
  };
  const invalid =
    menge.trim() !== "" && Number.isNaN(Number(menge.replace(",", ".")));
  const changed = () => {
    const p = parsed();
    return p.menge !== row.menge || p.einheit !== row.einheit;
  };
  const cls = decision ? decision.status : row.needs_review ? "flagged" : "";

  return (
    <>
      <tr className={cls}>
        <td className="pos">
          {row.position}
          <div className="muted">{row.section}</div>
        </td>
        <td>
          {row.kurztext}
          {row.source_text && (
            <div>
              <button className="link" onClick={() => setOpen(!open)}>
                {open ? "Hide original text" : "Show original text"}
              </button>
            </div>
          )}
        </td>
        <td>
          <input
            className={invalid ? "num bad" : "num"}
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
            <span key={f} className="chip" title={flagHint(f)}>
              {flagLabel(f)}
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
              disabled={invalid}
              onClick={() =>
                onDecide(row, changed() ? "edited" : "confirmed", parsed())
              }
            >
              {changed() ? "Save edit" : "Confirm"}
            </button>
          )}
        </td>
      </tr>
      {open && row.source_text && (
        <tr className="sourcerow">
          <td colSpan={6}>
            <SourceText text={row.source_text} />
          </td>
        </tr>
      )}
    </>
  );
}
