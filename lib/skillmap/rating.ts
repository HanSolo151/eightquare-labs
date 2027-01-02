export function lichessUserRating(raw: unknown, username: string): number | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !username.trim()) return null;
  const players = (raw as Record<string, unknown>).players;
  if (!players || typeof players !== "object" || Array.isArray(players)) return null;
  const record = players as Record<string, unknown>;
  for (const color of ["white", "black"] as const) {
    const entry = record[color];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const player = entry as Record<string, unknown>;
    const user = player.user;
    if (!user || typeof user !== "object" || Array.isArray(user)) continue;
    if (typeof (user as Record<string, unknown>).name !== "string" || (user as Record<string, unknown>).name!.toString().toLowerCase() !== username.trim().toLowerCase()) continue;
    return typeof player.rating === "number" && Number.isSafeInteger(player.rating) ? player.rating : null;
  }
  return null;
}
