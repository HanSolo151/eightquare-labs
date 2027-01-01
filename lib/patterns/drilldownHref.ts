// Kept apart from getPatternsData so client components can link to games
// without pulling the database client into the browser bundle.
export function heatmapDrilldownHref(phase: "opening" | "middlegame" | "endgame", severity: "low" | "medium" | "high"): string {
  return `/dashboard/games?${new URLSearchParams({ phase, severity }).toString()}`;
}
