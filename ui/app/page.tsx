"use client";

import { useEffect, useMemo, useState } from "react";
import { download, finalRows, toCsv } from "@/lib/export";
import { agreement, summarize } from "@/lib/ai";
import { flagLabel } from "@/lib/flags";
import type { Decision, Edit, Results, Row } from "@/lib/types";
import PdfUpload from "./PdfUpload";
import Rail from "./components/Rail";
import Ledger from "./components/Ledger";

type Filter = "needs" | "all" | "differ" | "missed";

function parseResults(text: string): Results {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.rows) || !data.stats) {
    throw new Error("This does not look like a results file from boq.run");
  }
  return data as Results;
}

async function probe(url: string): Promise<Results | null> {
  try {
    const res = await fetch(url);
    return res.ok ? parseResults(await res.text()) : null;
  } catch {
    return null;
  }
}

function Explainer() {
  return (
    <details className="explainer">
      <summary>How the AI is used</summary>
      <ul>
        <li>
          Gemini receives the text of each position and must answer in a fixed
          JSON format: position, short text, quantity and unit.
        </li>
        <li>
          Temperature is 0, so the same text always gives the same answer.
        </li>
        <li>
          Its answer is never taken on trust. A second, rule-based reader
          extracts the same fields from the same text and the two are compared.
        </li>
        <li>
          Every difference, every position the AI skipped and every position it
          invented is flagged for you. Rows where both readers agree can be
          signed off in one click.
        </li>
      </ul>
    </details>
  );
}

export default function Page() {
  const [data, setData] = useState<Results | null>(null);
  const [demo, setDemo] = useState<Results | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [filter, setFilter] = useState<Filter>("needs");
  const [query, setQuery] = useState("");
  const [section, setSection] = useState("");
  const [runKey, setRunKey] = useState(0); // restarts the one-off line animation for each new result
  const storageKey = data
    ? `boq-review:${data.source}:${data.stats.with_llm ? "ai" : "rules"}`
    : null;

  // Optional files: a results file for local work and a prepared AI example for the public demo.
  useEffect(() => {
    Promise.all([probe("/results.json"), probe("/demo.json")])
      .then(([local, example]) => {
        if (example?.stats.with_llm) setDemo(example);
        if (local) accept(local);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  function accept(results: Results) {
    setData(results);
    setError(null);
    setFilter(results.stats.needs_review > 0 ? "needs" : "all");
    setSection("");
    setQuery("");
    setRunKey((k) => k + 1);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    try {
      accept(parseResults(await file.text()));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const summary = useMemo(
    () => (data ? summarize(data, decisions) : null),
    [data, decisions],
  );
  const withAi = data?.stats.with_llm ?? false;

  const sections = useMemo(
    () =>
      [...new Set((data?.rows ?? []).map((r) => r.section))].filter(Boolean),
    [data],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.rows ?? []).filter((r) => {
      const a = agreement(r, withAi);
      const byFilter =
        filter === "all" ||
        (filter === "needs" && r.needs_review) ||
        (filter === "differ" && (a === "disagree" || a === "ai_extra")) ||
        (filter === "missed" && a === "ai_missed");
      return (
        byFilter &&
        (!section || r.section === section) &&
        (!q ||
          r.position.toLowerCase().includes(q) ||
          r.kurztext.toLowerCase().includes(q))
      );
    });
  }, [data, filter, section, query, withAi]);

  const agreedOpen = useMemo(
    () =>
      (data?.rows ?? []).filter(
        (r) =>
          agreement(r, withAi) === "agree" &&
          !r.needs_review &&
          !decisions[r.position],
      ),
    [data, decisions, withAi],
  );

  const decide = (row: Row, status: Decision["status"], edit: Edit) =>
    setDecisions((d) => ({ ...d, [row.position]: { status, edit } }));
  const undo = (pos: string) =>
    setDecisions((d) => {
      const { [pos]: _removed, ...rest } = d;
      return rest;
    });
  const signOffAgreed = () =>
    setDecisions((d) => {
      const next = { ...d };
      for (const r of agreedOpen) {
        next[r.position] = {
          status: "confirmed",
          edit: { menge: r.menge, einheit: r.einheit },
        };
      }
      return next;
    });

  const topbar = (
    <header className="topbar">
      <span className="brand">BoQ Extractor</span>
      <span className={withAi ? "mode mode-ai" : "mode"}>
        {!data
          ? "AI-assisted review"
          : withAi
            ? "✦ Gemini AI reader on"
            : "Rules reader only"}
      </span>
    </header>
  );

  if (loading)
    return (
      <div className="shell">
        {topbar}
        <p className="muted">Loading…</p>
      </div>
    );

  if (!data)
    return (
      <div className="shell">
        {topbar}
        <section className="hero">
          <h1>Bills of quantities, read twice</h1>
          <p className="lede">
            A rules reader and Gemini AI each extract every position from a
            German Leistungsverzeichnis. Where they disagree, you decide.
          </p>
        </section>
        <Rail summary={null} />
        <Explainer />
        <section className="intake-panel">
          <h2>Try it on a document</h2>
          <PdfUpload
            demoAvailable={Boolean(demo)}
            onStart={() => setError(null)}
            onData={accept}
            onError={setError}
          />
          {error && <p className="error">{error}</p>}
          {demo && (
            <div className="demo-row">
              <button className="ai" onClick={() => accept(demo)}>
                ✦ Open the AI example
              </button>
              <span className="muted small">
                Gemini output for {demo.source}, prepared in advance.
              </span>
            </div>
          )}
          <p className="muted small">
            Already have a results file?{" "}
            <label className="textlink">
              Open it
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => onFile(e.target.files?.[0])}
              />
            </label>
          </p>
        </section>
      </div>
    );

  const flaggedLeft = (summary?.flagged ?? 0) - (summary?.signed ?? 0);
  const filters: { id: Filter; label: string; n: number; show: boolean }[] = [
    {
      id: "needs",
      label: "Needs review",
      n: summary?.flagged ?? 0,
      show: true,
    },
    {
      id: "differ",
      label: "AI differs",
      n: (summary?.disagree ?? 0) + (summary?.aiExtra ?? 0),
      show: withAi,
    },
    {
      id: "missed",
      label: "AI skipped",
      n: summary?.aiMissed ?? 0,
      show: withAi,
    },
    { id: "all", label: "All positions", n: summary?.total ?? 0, show: true },
  ];

  return (
    <div className="shell">
      {topbar}
      <section className="titlebar">
        <div>
          <h1>{data.source}</h1>
          <p className="muted">
            {summary?.total} positions
            {withAi
              ? `, ${summary?.agree} where both readers agree, ${(summary?.disagree ?? 0) + (summary?.aiExtra ?? 0) + (summary?.aiMissed ?? 0)} where they do not`
              : ", read by the rules reader only"}
          </p>
        </div>
        <PdfUpload
          demoAvailable={Boolean(demo)}
          onStart={() => setError(null)}
          onData={accept}
          onError={setError}
          label="Upload another PDF"
        />
      </section>

      <div key={runKey} className="rail-run">
        <Rail summary={summary} source={data.source} />
      </div>

      {!withAi && (
        <p className="banner">
          This result comes from the rules reader only, so the AI column stays
          empty.
          {demo && (
            <>
              {" "}
              <button className="ai" onClick={() => accept(demo)}>
                ✦ Open the AI example
              </button>
            </>
          )}
        </p>
      )}
      <Explainer />

      <div className="toolbar">
        <div className="seg" role="group" aria-label="Filter positions">
          {filters
            .filter((f) => f.show)
            .map((f) => (
              <button
                key={f.id}
                className={filter === f.id ? "on" : ""}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label} <span className="count">{f.n}</span>
              </button>
            ))}
        </div>
        <input
          className="search"
          placeholder="Search number or text"
          aria-label="Search positions"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          aria-label="Section"
        >
          <option value="">All sections</option>
          {sections.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        {Object.keys(data.stats.flags).length > 0 && (
          <span className="muted small">
            {Object.entries(data.stats.flags)
              .map(([f, n]) => `${flagLabel(f)} ${n}`)
              .join(", ")}
          </span>
        )}
      </div>

      <div className="toolbar">
        {withAi && agreedOpen.length > 0 && (
          <button className="ai" onClick={signOffAgreed}>
            Sign off the {agreedOpen.length} positions where both readers agree
          </button>
        )}
        <span className="muted">
          {flaggedLeft === 0
            ? "Every flagged position is done."
            : `${flaggedLeft} flagged positions left.`}{" "}
          Showing {rows.length} of {data.rows.length}.
        </span>
        <span className="spacer" />
        <button
          onClick={() =>
            download(
              "boq-reviewed.csv",
              toCsv(finalRows(data.rows, decisions)),
              "text/csv",
            )
          }
        >
          Download CSV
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
          Download JSON
        </button>
      </div>
      {error && (
        <p className="error">{error} The previous result is still shown.</p>
      )}

      <Ledger
        rows={rows}
        decisions={decisions}
        withAi={withAi}
        onDecide={decide}
        onUndo={undo}
        sourceKey={`${data.source}:${withAi}`}
      />
    </div>
  );
}
