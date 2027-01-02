"use client";

import { useState } from "react";
import type { DiagnosisInsight } from "@/lib/diagnosis/cheapSignals";
import { trackClient } from "@/lib/analytics/client";

interface DiagnosisResponse {
  insight?: DiagnosisInsight;
  gameCount?: number;
  signalTypes?: DiagnosisInsight["type"][];
  error?: string;
}

export default function AnonymousDiagnosis() {
  const [username, setUsername] = useState("");
  const [insight, setInsight] = useState<DiagnosisInsight | null>(null);
  const [gameCount, setGameCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function diagnose(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setInsight(null);
    try {
      const normalizedUsername = username.trim();
      const response = await fetch("/api/diagnosis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: normalizedUsername }),
        cache: "no-store",
      });
      const payload = await response.json() as DiagnosisResponse;
      if (!response.ok || !payload.insight) throw new Error(payload.error ?? "Could not create your diagnosis.");
      setInsight(payload.insight);
      setGameCount(payload.gameCount ?? 0);
      void trackClient("anonymous_diagnosis.run", {
        username: normalizedUsername,
        signalTypes: payload.signalTypes ?? [],
        gameCount: payload.gameCount ?? 0,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create your diagnosis.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-paper px-5 py-12 text-ink">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-math-grid opacity-80" />
      <div className="w-full max-w-xl space-y-8">
        <header className="text-center">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-mute">EightSquare Labs · your games, your patterns</p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Find one thing your games keep telling you.</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-mute">Enter a public Lichess username. I’ll look at recent results, openings, and clocks. No engine analysis runs on this preview.</p>
        </header>

        <form onSubmit={diagnose} className="mx-auto flex w-full max-w-md flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="diagnosis-username">Lichess username</label>
          <input
            id="diagnosis-username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            minLength={2}
            maxLength={30}
            pattern="[A-Za-z0-9_-]{2,30}"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Lichess username"
            className="min-w-0 flex-1 rounded-full border border-line-strong bg-card px-5 py-3 text-sm outline-none placeholder:text-mute focus:border-gold-ink"
          />
          <button disabled={loading} className="rounded-full bg-ink px-6 py-3 text-sm font-medium text-paper transition hover:opacity-90 disabled:opacity-50">
            {loading ? "Looking through games…" : "Show me one pattern"}
          </button>
        </form>

        {error && <p role="alert" className="mx-auto max-w-md rounded-2xl border border-neg/30 bg-neg/5 px-4 py-3 text-sm text-neg">{error}</p>}
        {insight && (
          <section aria-live="polite" className="mx-auto max-w-md rounded-3xl border border-line bg-card p-6 shadow-sm sm:p-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">One pattern · {gameCount} recent games</p>
            <h2 className="mt-3 text-xl font-semibold leading-snug">{insight.headline}</h2>
            <p className="mt-3 text-sm leading-6 text-mute">{insight.detail}</p>
            {insight.confidence === "insufficient" && <p className="mt-4 text-xs text-mute">Early read · {insight.sampleSize} games in this sample. I’ll need more games before calling this a reliable pattern.</p>}
            <a href="/login?claim=diagnosis" className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-ink px-5 py-3 text-center text-sm font-medium text-paper transition hover:opacity-90">
              Sign in to see the move and start fixing it
            </a>
          </section>
        )}
        <p className="text-center text-[11px] leading-5 text-faint">A public-history preview only. It does not run Stockfish or save your games.</p>
      </div>
    </main>
  );
}
