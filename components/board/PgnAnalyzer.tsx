"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { analyzePgn, loadPgnSession } from "@/lib/profile-cache";
import type { PgnSessionResult } from "@/lib/profile-cache-types";
import type { FlaggedMove } from "@/types";
import GameReplay from "./GameReplay";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";

function headerName(headers: Record<string, string>, key: string): string | null {
  const value = headers[key]?.trim();
  return value && value !== "?" ? value : null;
}

function headerRating(headers: Record<string, string>, eloKeys: string[]): number | null {
  for (const key of eloKeys) {
    const raw = headers[key];
    if (raw === undefined) continue;
    const rating = Number.parseInt(raw, 10);
    if (Number.isFinite(rating) && rating > 0) return rating;
  }
  return null;
}

function toReplayFlag(flag: FlaggedMove) {
  return {
    ply: flag.ply,
    san: flag.san,
    severity: flag.severity,
    flagType: flag.flagType,
    cpLoss: flag.cpLoss,
    mateBefore: flag.mateBefore,
    mateAfter: flag.mateAfter,
    evalConfidence: flag.evalConfidence,
    explanation: flag.explanation,
    timeSpentSec: flag.timeSpentSec,
    phaseAvgSec: flag.phaseAvgSec,
    timeRatio: flag.timeRatio,
    gamePhase: flag.gamePhase,
    patternDescription: null,
    findability: flag.findability ?? null,
  };
}

export default function PgnAnalyzer() {
  const [pgnText, setPgnText] = useState("");
  const [playerColor, setPlayerColor] = useState<"white" | "black">("white");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<PgnSessionResult | null>(null);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    // Deferred so the restore doesn't setState synchronously inside the effect.
    const timer = setTimeout(() => {
      try {
        const saved = loadPgnSession();
        if (saved) {
          setSession(saved);
          setPlayerColor(saved.playerColor);
        }
      } catch {
        // A malformed session blob is simply ignored.
      }
      setRestored(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const playerFlags = useMemo(
    () => session ? session.flaggedMoments.filter((flag) => flag.color === session.playerColor).map(toReplayFlag) : [],
    [session],
  );

  const opponentName = useMemo(() => {
    if (!session) return "PGN opponent";
    const name = headerName(session.headers, session.playerColor === "white" ? "Black" : "White");
    return name ?? "PGN opponent";
  }, [session]);

  const ratings = useMemo(() => {
    if (!session) return { player: null, opponent: null };
    const white = headerRating(session.headers, ["WhiteElo", "WhiteRating", "WhiteFide"]);
    const black = headerRating(session.headers, ["BlackElo", "BlackRating", "BlackFide"]);
    return session.playerColor === "white"
      ? { player: white, opponent: black }
      : { player: black, opponent: white };
  }, [session]);

  async function handleAnalyze() {
    setBusy(true);
    setError(null);
    try {
      setSession(await analyzePgn(pgnText, playerColor));
      setPgnText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setSession(null);
    setError(null);
  }

  if (!restored) return null;

  if (session) {
    const resultLabel = session.headers.Result ?? null;
    return (
      <div className="mx-auto max-w-6xl space-y-6 pb-12">
        <PageHeader
          eyebrow="PGN lab · guest analysis"
          title={`vs ${opponentName}`}
          description={
            <>
              {session.playerColor === "white" ? "You played White" : "You played Black"}
              {resultLabel ? ` · ${resultLabel}` : ""}
              {" · analyzed in this browser only — nothing was saved to an account."}
            </>
          }
          aside={
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" onClick={reset}>Analyze another game</Button>
              <Button href="/login" variant="primary">Sign in to save your games →</Button>
            </div>
          }
        />
        <GameReplay
          key={session.id}
          gameId={session.id}
          moves={session.moves}
          pgn={session.pgn}
          flags={playerFlags}
          evalPoints={session.gameEval.points}
          playerColor={session.playerColor}
          maiaRating={ratings.opponent}
          humanRating={ratings.player}
          opponentUsername={opponentName}
          effectiveRatingFires={false}
          persistSparResolution={false}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <PageHeader
        eyebrow="PGN lab"
        title="Analyze a single game"
        description="Paste a PGN from Chess.com, Lichess, or anywhere else. Stockfish evaluates every move in your browser — no account needed, nothing leaves this device."
      />
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-ink">Which side did you play?</h2>
          <div className="flex gap-1 rounded-xl bg-panel p-1" role="group" aria-label="Your color">
            {(["white", "black"] as const).map((color) => (
              <Button
                key={color}
                type="button"
                size="sm"
                variant={playerColor === color ? "primary" : "ghost"}
                onClick={() => setPlayerColor(color)}
              >
                {color === "white" ? "White" : "Black"}
              </Button>
            ))}
          </div>
        </div>
        <textarea
          value={pgnText}
          onChange={(event) => setPgnText(event.target.value)}
          placeholder={"[Event \"Casual Game\"]\n[Site \"https://lichess.org/\"]\n[White \"alice\"]\n[Black \"bob\"]\n[Result \"1-0\"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 …"}
          rows={10}
          className="w-full rounded-xl border border-line-strong bg-paper/60 px-3.5 py-2.5 font-mono text-xs text-ink outline-none transition placeholder:text-mute focus:border-line-strong"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-mute">One game per analysis · depth-16 eval takes a moment for long games</p>
          <Button type="button" variant="primary" onClick={() => void handleAnalyze()} disabled={busy || !pgnText.trim()}>
            {busy ? "Analyzing…" : "Analyze game"}
          </Button>
        </div>
        {busy && <p className="text-xs text-mute" role="status">Running Stockfish through every position — keep this tab open.</p>}
        {error && <p className="text-xs text-neg" role="alert">{error}</p>}
      </Card>
      <p className="text-xs text-mute">
        Want the full archive instead? <Link href="/" className="text-gold-ink hover:underline">Connect an account or paste games from the home screen</Link>.
      </p>
    </div>
  );
}
