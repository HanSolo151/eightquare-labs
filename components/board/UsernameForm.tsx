"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/Brand";

export default function UsernameForm({
  onSubmit,
}: {
  onSubmit: (username: string, chessUsername: string, providers: "lichess" | "chesscom" | "both") => void;
}) {
  const [value, setValue] = useState("");
  const [chessValue, setChessValue] = useState("");
  const [provider, setProvider] = useState<"lichess" | "chesscom" | "both">("lichess");
  const router = useRouter();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    const chessTrimmed = chessValue.trim();
    if ((provider === "lichess" || provider === "both") && !trimmed) return;
    if ((provider === "chesscom" || provider === "both") && !chessTrimmed) return;
    onSubmit(trimmed, chessTrimmed, provider);
  }

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-paper px-4 py-5 text-ink sm:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-math-grid opacity-80" />
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between border-b border-line pb-4">
          <Link href="/" className="flex items-center gap-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
            <BrandMark className="h-9 w-[185px] sm:w-[205px]" />
          </Link>
          <Button type="button" variant="ghost" onClick={() => router.push("/login")}>Sign in</Button>
        </header>

        <section className="mx-auto grid max-w-5xl items-center gap-2 py-7 sm:py-10 lg:grid-cols-[1fr_0.9fr] lg:gap-12">
          <div>
            <p className="mb-3 text-[10px] font-medium uppercase tracking-[0.34em] text-gold-ink/70">Games · Analysis · Practice</p>
            <h1 className="max-w-xl text-3xl font-semibold tracking-tight text-ink sm:text-5xl">Your games have a story.</h1>
            <p className="mt-4 max-w-lg text-sm leading-6 text-mute sm:text-base">Bring your chess archive in. Find the turning points, understand your patterns, and practice the positions that matter.</p>

            <form onSubmit={handleSubmit} className="mt-7 rounded-2xl border border-line bg-card/90 p-4 shadow-2xl shadow-black/30 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-medium text-ink">Start with your chess account</h2>
                <div className="flex gap-1 rounded-xl bg-panel p-1" role="group" aria-label="Chess platform">
                  {(["lichess", "chesscom", "both"] as const).map((choice) => <Button key={choice} type="button" size="sm" variant={provider === choice ? "primary" : "ghost"} onClick={() => setProvider(choice)}>{choice === "chesscom" ? "Chess.com" : choice === "both" ? "Both" : "Lichess"}</Button>)}
                </div>
              </div>
              <div className={`grid gap-3 ${provider === "both" ? "sm:grid-cols-2" : ""}`}>
                {(provider === "lichess" || provider === "both") && <label htmlFor="lichess-username" className="grid gap-1.5 text-xs text-mute">Lichess username<input id="lichess-username" className="h-11 rounded-lg border border-line bg-paper px-3 text-sm text-ink outline-none placeholder:text-mute focus:border-gold/60 focus:ring-2 focus:ring-gold/10" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. brino" autoFocus /></label>}
                {(provider === "chesscom" || provider === "both") && <label htmlFor="chesscom-username" className="grid gap-1.5 text-xs text-mute">Chess.com username<input id="chesscom-username" className="h-11 rounded-lg border border-line bg-paper px-3 text-sm text-ink outline-none placeholder:text-mute focus:border-gold/60 focus:ring-2 focus:ring-gold/10" value={chessValue} onChange={(e) => setChessValue(e.target.value)} placeholder="e.g. Hikaru" /></label>}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-mute">No connection required for a guest preview.</p>
                <Button type="submit" variant="primary" size="md" disabled={(provider === "lichess" && !value.trim()) || (provider === "chesscom" && !chessValue.trim()) || (provider === "both" && (!value.trim() || !chessValue.trim()))}>Load games <span aria-hidden="true">→</span></Button>
              </div>
            </form>
            <p className="mt-4 text-center text-xs text-mute">Just one game? <Link href="/pgn" className="text-gold-ink underline-offset-2 hover:underline">Paste a PGN and analyze it →</Link></p>
          </div>
          <div className="mx-auto w-full max-w-[300px] lg:max-w-[340px]">
            <Image src="/brand/mascot.jpeg" alt="EightSquare Labs mascot holding a chess piece above a glowing chessboard" width={626} height={390} priority className="mx-auto h-auto w-full rounded-2xl object-contain drop-shadow-[0_0_28px_rgba(245,200,66,0.1)]" />
          </div>
        </section>
      </div>
    </main>
  );
}
