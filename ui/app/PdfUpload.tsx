"use client";

import { useEffect, useState } from "react";
import type { Results } from "@/lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type Props = {
  onData: (data: Results) => void;
  onError: (message: string) => void;
  label?: string;
};

export default function PdfUpload({
  onData,
  onError,
  label = "Upload PDF",
}: Props) {
  const [busy, setBusy] = useState(false);
  const [useLlm, setUseLlm] = useState(false);
  // null = API not reachable, otherwise whether Gemini is configured on the server
  const [llmAvailable, setLlmAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then((r) => r.json())
      .then((h) => setLlmAvailable(Boolean(h.llm_available)))
      .catch(() => setLlmAvailable(null));
  }, []);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("use_llm", String(useLlm));
      let res: Response;
      try {
        res = await fetch(`${API_URL}/extract`, { method: "POST", body: form });
      } catch {
        throw new Error(
          `Cannot reach the API at ${API_URL}. Start it with: uvicorn boq.api:app --port 8000`,
        );
      }
      const body = await res.json().catch(() => null);
      if (!res.ok)
        throw new Error(body?.detail ?? `API error: HTTP ${res.status}`);
      onData(body as Results);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="upload">
      <label className={busy ? "filebtn primary disabled" : "filebtn primary"}>
        {busy ? "Extracting…" : label}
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
      <label className={llmAvailable ? "" : "muted"}>
        <input
          type="checkbox"
          checked={useLlm}
          disabled={busy || !llmAvailable}
          onChange={(e) => setUseLlm(e.target.checked)}
        />{" "}
        also run the LLM (Gemini)
      </label>
      {llmAvailable === null && (
        <span className="muted">API not reachable at {API_URL}</span>
      )}
      {llmAvailable === false && (
        <span className="muted">LLM not configured on the server (.env)</span>
      )}
      {busy && (
        <span className="muted">
          This can take a few seconds, or minutes with the LLM.
        </span>
      )}
    </div>
  );
}
