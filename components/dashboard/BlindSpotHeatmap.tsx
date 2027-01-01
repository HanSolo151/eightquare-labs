"use client";

import Link from "next/link";
import { useState } from "react";
import type { BiasData, HeatmapTheme, SquareView } from "@/lib/bias/getBiasData";
import Toggle from "@/components/ui/Toggle";
import Card from "@/components/ui/Card";

const THEMES: { id: HeatmapTheme; label: string }[] = [
  { id: "blunderDensity", label: "Critical moments" },
  { id: "timePressure", label: "Time pressure" },
  { id: "accuracy", label: "Accuracy" },
];

function heatOverlay(value: number, pressureMode: boolean): string {
  const intensity = Math.max(0, Math.min(1, value));
  const alpha = (0.14 + intensity * 0.72).toFixed(3);
  return pressureMode
    ? `rgb(var(--heat-cool) / ${alpha})`
    : `rgb(var(--heat-tint) / ${alpha})`;
}

function isLightSquare(squareName: string): boolean {
  const fileIdx = squareName.charCodeAt(0) - 97;
  const rankIdx = Number(squareName[1]) - 1;
  return (fileIdx + rankIdx) % 2 === 1;
}

function squaresInBoardOrder(squares: SquareView[]) {
  const byName = new Map(squares.map((square) => [square.square, square]));
  return Array.from({ length: 64 }, (_, index) => {
    const file = String.fromCharCode(97 + index % 8);
    const rank = 8 - Math.floor(index / 8);
    return byName.get(`${file}${rank}`)!;
  });
}

export function gamesHref(square: SquareView) {
  if (!square.flaggedPositions.length) return null;
  const positions = square.flaggedPositions.slice(0, 50);
  const params = new URLSearchParams({
    gameIds: [...new Set(positions.map((position) => position.gameId))].join(","),
    occurrences: positions.map((position) => `${position.gameId}:${position.ply}`).join(","),
    occurrenceCount: String(square.flaggedCount),
  });
  return `/dashboard/games?${params.toString()}`;
}

function focusForTheme(theme: HeatmapTheme, squares: SquareView[]) {
  if (theme === "blunderDensity") {
    const totalFlags = squares.reduce((sum, square) => sum + square.flaggedCount, 0);
    const square = [...squares].sort((a, b) => b.flaggedCount - a.flaggedCount)[0];
    return square?.flaggedCount ? {
      label: "Nemesis square",
      square,
      detail: `${Math.round(square.flaggedCount / totalFlags * 100)}% of flagged moves · ${square.flaggedCount} of ${totalFlags}`,
    } : null;
  }
  if (theme === "timePressure") {
    const totalUnder30 = squares.reduce((sum, square) => sum + square.under30Count, 0);
    const square = [...squares].sort((a, b) => b.under30Count - a.under30Count)[0];
    return square?.under30Count ? {
      label: "Most under pressure",
      square,
      detail: `${square.under30Count} of ${totalUnder30} moves made with under 30 seconds` ,
    } : null;
  }
  const eligible = squares.filter((square) => square.moveCount >= 5);
  const square = [...eligible].sort((a, b) => (1 - a.flaggedCount / a.moveCount) - (1 - b.flaggedCount / b.moveCount))[0];
  return square ? {
      label: "Most flagged",
    square,
    detail: `${Math.round(square.flaggedCount / square.moveCount * 100)}% flagged · ${square.flaggedCount} of ${square.moveCount} moves`,
  } : null;
}

function GhostBoard() {
  const squares = Array.from({ length: 64 }, (_, index) => {
    const file = String.fromCharCode(97 + index % 8);
    const rank = 8 - Math.floor(index / 8);
    return `${file}${rank}`;
  });
  return <div aria-hidden="true" className="board-frame mx-auto grid aspect-square w-full max-w-[300px] grid-cols-8 overflow-hidden rounded-md p-1 opacity-60">
    {squares.map((square) => (
      <div
        key={square}
        style={{ backgroundColor: isLightSquare(square) ? "var(--heat-base-light)" : "var(--heat-base-dark)" }}
        className="aspect-square"
      />
    ))}
  </div>;
}

function SquareDetails({ square, flagOnly }: { square: SquareView; flagOnly: boolean }) {
  const href = gamesHref(square);
  return <div className="space-y-3">
    <dl className="grid grid-cols-2 gap-3 text-xs">
      <div className="rounded-lg border border-line bg-well/60 px-3 py-2">
        <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-3">Flagged</dt>
        <dd className="notation mt-0.5 text-base font-semibold text-ink">
          {square.flaggedCount}{!flagOnly && <span className="font-sans text-xs font-normal text-ink-3"> / {square.moveCount}</span>}
        </dd>
      </div>
      <div className="rounded-lg border border-line bg-well/60 px-3 py-2">
        <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-3">Avg swing</dt>
        <dd className="notation mt-0.5 text-base font-semibold text-ink">
          {square.avgCpLoss !== null ? `−${(square.avgCpLoss / 100).toFixed(1)}` : "—"}
        </dd>
      </div>
    </dl>
    {square.clockDataCount > 0 && (
      <p className="text-xs text-ink-2">
        <span className="notation font-semibold text-ink">{square.under30Count}</span> of {square.clockDataCount} clocked moves under 30s
      </p>
    )}
    {square.topFlagTypes.length > 0 && (
      <p className="text-xs text-ink-3">Most often: <span className="text-ink-2">{square.topFlagTypes.join(", ")}</span></p>
    )}
    {href && (
      <Link href={href} className="inline-flex items-center gap-1.5 text-xs font-medium text-baize hover:text-baize-hover">
        Review {square.flaggedCount} flagged {square.flaggedCount === 1 ? "move" : "moves"} <span aria-hidden="true">→</span>
      </Link>
    )}
  </div>;
}

export default function BlindSpotHeatmap({
  data,
  initialTheme = "blunderDensity",
  showThemeControls = true,
}: {
  data: BiasData;
  initialTheme?: HeatmapTheme;
  showThemeControls?: boolean;
}) {
  const [theme, setTheme] = useState<HeatmapTheme>(initialTheme);
  const [hovered, setHovered] = useState<SquareView | null>(null);
  const [selectedSquareName, setSelectedSquareName] = useState<string | null>(null);
  const visibleThemes = THEMES.filter((item) => (data.availableThemes ?? THEMES.map((entry) => entry.id)).includes(item.id));
  const activeTheme = visibleThemes.some((item) => item.id === theme) ? theme : visibleThemes[0]?.id ?? "blunderDensity";
  const squares = data.squares[activeTheme];
  const orderedSquares = squaresInBoardOrder(squares);
  const focus = focusForTheme(activeTheme, squares);
  const selectedSquare = hovered ?? squares.find((square) => square.square === selectedSquareName) ?? focus?.square ?? squares[0]!;

  if (!data.meetsThreshold) {
    return <Card className="grid items-center gap-5 p-4 @md:grid-cols-[minmax(180px,0.8fr)_1.2fr] @md:p-6">
      <GhostBoard />
      <div className="text-center sm:text-left">
        <p className="text-sm font-medium text-ink">Your heatmap is taking shape</p>
        <p className="mt-2 text-xs leading-5 text-mute">{data.sampleSize} flagged {data.sampleSize === 1 ? "move" : "moves"} mapped so far. The picture firms up as more of your games finish analysis.</p>
      </div>
    </Card>;
  }

  return <div className="@container">
    {showThemeControls && visibleThemes.length > 1 && <div className="mb-4"><Toggle value={activeTheme} options={visibleThemes.map((item) => ({ value: item.id, label: item.label }))} onChange={(theme) => { setTheme(theme); setHovered(null); setSelectedSquareName(null); }} ariaLabel="Heatmap view" /></div>}

    <div className="grid w-full items-start gap-5 @xl:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-[500px] @xl:mx-0">
        <div className="board-frame overflow-hidden rounded-lg p-1.5">
          <div className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-sm border border-line-strong/40" role="group" aria-label={`${activeTheme} chessboard heatmap`} onMouseLeave={() => setHovered(null)}>
            {orderedSquares.map((square) => {
              const pressureMode = activeTheme === "timePressure";
              const signalCount = pressureMode ? square.under30Count : square.flaggedCount;
              const active = signalCount > 0 && (data.flagOnly || square.moveCount > 0 || (pressureMode && square.clockDataCount > 0));
              const colorValue = activeTheme === "accuracy" ? 1 - square.value : square.value;
              const description = activeTheme === "timePressure"
                ? `${square.square}: ${square.under30Count} moves under 30 seconds from ${square.clockDataCount} clocked moves`
                : `${square.square}: ${square.flaggedCount} flagged moves from ${square.moveCount} total moves`;
              const href = gamesHref(square);
              const isSelected = square.square === selectedSquareName || (!selectedSquareName && !hovered && square.square === focus?.square.square);
              const fileChar = square.square[0];
              const rankChar = square.square[1];
              const light = isLightSquare(square.square);
              const baseColor = light ? "var(--heat-base-light)" : "var(--heat-base-dark)";
              const className = `group relative flex aspect-square items-center justify-center transition-transform focus:z-10 focus:outline focus:outline-2 focus:outline-baize ${isSelected ? "z-10 ring-2 ring-inset ring-ink" : ""} ${href ? "cursor-pointer" : "cursor-default"}`;
              const style = { backgroundColor: baseColor };
              const events = {
                onMouseEnter: () => setHovered(square),
                onFocus: () => setHovered(square),
                onBlur: () => setHovered(null),
              };
              return <button key={square.square} type="button" {...events} onClick={() => { setSelectedSquareName(square.square); setHovered(null); }} style={style} className={className}
                aria-label={`${description}${href ? "; activate to review source games" : ""}`} title={description}>
                {active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: heatOverlay(colorValue, pressureMode) }}
                  />
                )}
                {fileChar === "a" && (
                  <span aria-hidden="true" className="pointer-events-none absolute left-1 top-0.5 font-mono text-[9px] font-semibold leading-none text-ink/55">
                    {rankChar}
                  </span>
                )}
                {rankChar === "1" && (
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-0.5 right-1 font-mono text-[9px] font-semibold leading-none text-ink/55">
                    {fileChar}
                  </span>
                )}
                {active && signalCount > 0 && (
                  <span className={`relative z-10 notation text-[10px] font-semibold leading-none ${colorValue > 0.48 ? "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]" : "text-ink/85"}`}>
                    {signalCount}
                  </span>
                )}
              </button>;
            })}
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-2.5 text-[10px] font-medium text-ink-3">
          <span>Low</span>
          <span
            className="h-2 flex-1 rounded-full border border-line"
            style={{
              background: activeTheme === "timePressure"
                ? "linear-gradient(90deg, var(--heat-base-light), rgb(var(--heat-cool) / 0.85))"
                : "linear-gradient(90deg, var(--heat-base-light), rgb(var(--heat-tint) / 0.86))",
            }}
          />
          <span>High concentration</span>
        </div>
      </div>

      <aside className="space-y-3">
        <Card as="section" className="overflow-hidden border-l-[3px] border-l-flag p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-flag">{hovered ? "Inspecting square" : focus?.label ?? "Square diagnosis"}</p>
              <p className="notation mt-1 text-5xl font-semibold leading-none tracking-tight text-ink sm:text-6xl">{selectedSquare.square}</p>
            </div>
            <span aria-hidden="true" className={`mt-1 h-3 w-3 rounded-sm border border-line-strong/40`} style={{ backgroundColor: isLightSquare(selectedSquare.square) ? "var(--board-light)" : "var(--board-dark)" }} />
          </div>
          <p className="mt-2.5 text-xs leading-5 text-ink-2">{hovered ? "Hovering square on your board" : focus?.detail ?? "No concentrated signal yet."}</p>
          <div className="mt-4 border-t border-line pt-4"><SquareDetails square={selectedSquare} flagOnly={data.flagOnly ?? false} /></div>
        </Card>

        {!data.flagOnly && <div className="grid gap-2 sm:grid-cols-3 @xl:grid-cols-1">
          {([ ["Rank", data.axes.ranks[0]], ["File", data.axes.files[0]], ["Diagonal", data.axes.diagonals[0]] ] as const).map(([kind, axis]) => <Card key={kind} variant="well" className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-3">{kind}</span>
            {axis ? <span className="text-right text-xs font-medium text-ink">{axis.label} <span className="notation ml-1 text-ink-3">{Math.round(axis.flaggedRate * 100)}%</span></span> : <span className="text-xs text-ink-3">—</span>}
          </Card>)}
        </div>}
        <p className="px-1 text-[11px] leading-5 text-ink-3">Numbers mark flagged moves per square. Based on {data.sampleSize} unique player moves.</p>
      </aside>
    </div>
  </div>;
}
