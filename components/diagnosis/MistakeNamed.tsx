"use client";

import { useState } from "react";
import { trackClient } from "@/lib/analytics/client";

const CATEGORIES = [
  ["opening", "Opening"],
  ["tactics", "Tactics"],
  ["time_scramble", "Time scramble"],
  ["endgame_conversion", "Endgame"],
  ["calculation", "Calculation"],
] as const;

export default function MistakeNamed({ positionId, context }: { positionId: string; context: "autopsy" | "spar" }) {
  const [reflection, setReflection] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "skipped" | "error">("idle");

  async function chooseCategory(value: string) {
    if (status === "saving" || category) return;
    setStatus("saving");
    const saved = await trackClient("mistake.named.category", { category: value as "opening" | "tactics" | "time_scramble" | "endgame_conversion" | "calculation", context });
    if (saved) {
      setCategory(value);
      setAnswered(true);
      setStatus("saved");
    } else setStatus("error");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const freeText = reflection.trim();
    if (freeText.length < 2 || status === "saving") return;
    setStatus("saving");
    const [savedFreeText, savedLegacy] = await Promise.all([
      trackClient("mistake.named.freetext", { freeText, context }),
      trackClient("mistake.named", { freeText, context }),
    ]);
    const saved = savedFreeText && savedLegacy;
    setAnswered(saved || answered);
    setStatus(saved ? "saved" : "error");
  }

  async function skip() {
    if (answered || status === "saving") return;
    setStatus("saving");
    const saved = await trackClient("mistake.skipped", { context });
    setStatus(saved ? "skipped" : "error");
  }

  return (
    <form onSubmit={submit} className="mt-5 rounded-2xl border border-line bg-panel/50 p-4">
      <p className="block text-xs font-medium text-ink">What do you think you missed here?</p>
      <p className="mt-1 text-[11px] leading-5 text-mute">Pick a pattern or add a sentence. This helps us tell whether the insight made sense to you.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {CATEGORIES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={category === value}
            disabled={Boolean(category) || status === "saving" || status === "skipped"}
            onClick={() => void chooseCategory(value)}
            className={`min-h-9 rounded-full border px-3 py-1.5 text-[11px] font-medium transition disabled:opacity-60 ${category === value ? "border-gold-ink bg-gold-wash text-ink" : "border-line-strong text-ink hover:bg-panel"}`}
          >{label}</button>
        ))}
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor={`mistake-reflection-${positionId}-${context}`}>Optional reflection</label>
        <textarea
          id={`mistake-reflection-${positionId}-${context}`}
          value={reflection}
          onChange={(event) => setReflection(event.target.value)}
          maxLength={500}
          rows={2}
          disabled={status === "skipped"}
          placeholder="I rushed the move because…"
          className="min-h-16 min-w-0 flex-1 resize-y rounded-xl border border-line bg-card px-3 py-2 text-xs leading-5 text-ink outline-none placeholder:text-mute focus:border-gold-ink disabled:opacity-70"
        />
        <button
          type="submit"
          disabled={reflection.trim().length < 2 || status === "saving" || status === "skipped"}
          className="min-h-10 self-end rounded-full border border-line-strong px-4 py-2 text-xs font-medium text-ink transition hover:bg-panel disabled:opacity-50"
        >{status === "saving" ? "Saving…" : status === "saved" ? "Saved" : "Save reflection"}</button>
      </div>
      {!answered && status !== "skipped" && <button type="button" onClick={() => void skip()} disabled={status === "saving"} className="mt-2 text-[11px] text-mute underline-offset-2 hover:text-ink hover:underline disabled:opacity-50">Skip for now</button>}
      {status === "skipped" && <p role="status" className="mt-2 text-[11px] text-mute">Skipped.</p>}
      {status === "error" && <p role="status" className="mt-2 text-[11px] text-neg">Could not save that response. Please try again.</p>}
    </form>
  );
}
