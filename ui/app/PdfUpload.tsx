"use client";

import { useEffect, useState } from "react";
import type { Results } from "@/lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const MAX_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 10);

type Server = "checking" | "ready" | "down";

type Props = {
  demoAvailable?: boolean;
  onStart?: () => void;
  onData: (data: Results) => void;
  onError: (message: string) => void;
  label?: string;
};

export default function PdfUpload({
  demoAvailable = false,
  onStart,
  onData,
  onError,
  label = "Upload PDF",
}: Props) {
  const [busy, setBusy] = useState(false);
  const [useLlm, setUseLlm] = useState(false); // Gemini is always off unless the user turns it on
  const [llmAvailable, setLlmAvailable] = useState(false);
  const [server, setServer] = useState<Server>("checking");
  const [slow, setSlow] = useState(false);

  // Ping /health right away. This also wakes a sleeping free-tier server.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const slowTimer = setTimeout(() => setSlow(true), 3000);
    let tries = 0;
    async function ping() {
      try {
        const res = await fetch(`${API_URL}/health`);
        if (res.ok) {
          const health = await res.json();
          if (!cancelled) {
            setLlmAvailable(Boolean(health.llm_available));
            setServer("ready");
          }
          return;
        }
      } catch {
        /* server still starting */
      }
      tries += 1;
      if (cancelled) return;
      if (tries >= 18)
        setServer("down"); // about 90 seconds
      else timer = setTimeout(ping, 5000);
    }
    ping();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(slowTimer);
    };
  }, []);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) {
      onError(
        `This file is ${(file.size / 1048576).toFixed(2)} MB, but the limit is ${MAX_MB} MB.`,
      );
      return;
    }
    onStart?.();
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("use_llm", String(useLlm && llmAvailable));
      let res: Response;
      try {
        res = await fetch(`${API_URL}/extract`, { method: "POST", body: form });
      } catch {
        throw new Error(
          "Cannot reach the server. On free hosting it may be waking up: wait a minute and try again.",
        );
      }
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const d = body?.detail;
        throw new Error(
          typeof d === "string" ? d : `Server error: HTTP ${res.status}`,
        );
      }
      onData(body as Results); // the previous result is replaced only here, after success
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="intake">
      <div className="intake-row">
        <label
          className={busy ? "filebtn primary disabled" : "filebtn primary"}
        >
          {busy ? "Processing…" : label}
          <input
            type="file"
            accept="application/pdf,.pdf"
            disabled={busy}
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = ""; // allow picking the same file again
            }}
          />
        </label>
        <span className="muted">PDF, up to {MAX_MB} MB</span>
      </div>
      <label className={llmAvailable ? "switch" : "switch switch-off"}>
        <input
          type="checkbox"
          checked={useLlm && llmAvailable}
          disabled={busy || !llmAvailable}
          onChange={(e) => setUseLlm(e.target.checked)}
        />
        <span className="track" aria-hidden />
        <span>
          <span aria-hidden>✦</span> Also run Gemini AI on this file
        </span>
      </label>
      {!llmAvailable && server === "ready" && (
        <p className="muted small">
          Switched off on this public demo to protect the free Gemini quota.
          {demoAvailable ? " The AI example shows what it produces." : ""}
        </p>
      )}
      {server === "checking" && slow && !busy && (
        <p className="notice">
          The server is starting (free hosting). This can take up to a minute.
        </p>
      )}
      {server === "down" && (
        <p className="error">
          The server is not answering. It may still be waking up: try again in a
          minute.
        </p>
      )}
      {busy && (
        <p className="notice">
          Processing… if the server was asleep, the first upload can take about
          a minute longer.
        </p>
      )}
    </div>
  );
}
