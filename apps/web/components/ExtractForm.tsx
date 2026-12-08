"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const STEPS = ["Loading the homepage", "Reading about, pricing and product pages", "Voting on colors", "Matching fonts to their sources", "Finding the logo", "Listening to the voice"];

export function ExtractForm({ examples }: { examples: string[] }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = url.trim();
    if (!value) return;
    const domain = value.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0]!.toLowerCase();
    if (examples.includes(domain)) {
      router.push(`/brand/${domain}`);
      return;
    }
    if (process.env.NEXT_PUBLIC_STATIC === "1") {
      // The static site can't drive a browser; the CLI does the same extraction locally.
      setError(null);
      setLocal(domain);
      return;
    }
    setBusy(true);
    setError(null);
    setStep(0);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 3500);
    try {
      const res = await fetch("/api/extract", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: value }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`);
      sessionStorage.setItem(`brandkit:${data.domain}`, JSON.stringify(data));
      router.push(`/brand/${data.domain}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    } finally {
      clearInterval(timer);
    }
  }

  return (
    <>
      <form className="extract" onSubmit={submit}>
        <input
          aria-label="Website"
          placeholder="Paste a website, e.g. stripe.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          inputMode="url"
        />
        <button className="btn" disabled={busy} type="submit">
          {busy ? <span className="spinner" aria-hidden /> : null}
          {busy ? "Extracting" : "Extract brand"}
        </button>
      </form>
      <div className={`status${error ? " err" : ""}`} role="status" aria-live="polite">
        {error ??
          (local ? (
            <>
              This page is static. Run it on your machine: <code>npx @rushi98/brandkit {local}</code>
            </>
          ) : busy ? (
            `${STEPS[step]}…`
          ) : (
            ""
          ))}
      </div>
    </>
  );
}
