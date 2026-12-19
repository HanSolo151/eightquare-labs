"use client";

import { useState } from "react";

export type GameProvider = "lichess" | "chesscom" | "combined";

export default function UsernameForm({
  onSubmit,
}: {
  onSubmit: (profile: { username: string; provider: GameProvider }) => void;
}) {
  const [value, setValue] = useState("");
  const [provider, setProvider] = useState<GameProvider>("lichess");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmit({ username: trimmed, provider });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-white/10 bg-black/30 p-4">
      <fieldset>
        <legend className="text-xs uppercase tracking-widest text-neutral-500">Game source</legend>
        <div className="mt-2 flex gap-2">
          {(["lichess", "chesscom", "combined"] as const).map((item) => <button key={item} type="button" onClick={() => setProvider(item)} aria-pressed={provider === item}
            className={`rounded border px-3 py-1.5 text-xs transition ${provider === item ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-100" : "border-white/10 text-neutral-400 hover:text-white"}`}>
            {item === "lichess" ? "Lichess" : item === "chesscom" ? "Chess.com" : "Both"}
          </button>)}
        </div>
      </fieldset>
      <label htmlFor="player-username" className="sr-only">{provider === "lichess" ? "Lichess" : provider === "chesscom" ? "Chess.com" : "Lichess and Chess.com"} username</label>
      <input
        id="player-username"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={provider === "lichess" ? "Lichess username, e.g. brino" : provider === "chesscom" ? "Chess.com username, e.g. hikaru" : "Same username on both platforms"}
        autoFocus
      />
      <div className="flex items-center justify-between gap-3"><p className="text-xs text-neutral-500">{provider === "lichess" ? "Loads recent public rapid games." : provider === "chesscom" ? "Imports public rapid archives for browser analysis." : "Merges both public rapid archives in one analysis window."}</p><button type="submit" disabled={!value.trim()}>Load games</button></div>
    </form>
  );
}
