export type SourceFilter = "all" | "lichess" | "chesscom";
export const SOURCE_COOKIE = "8sq_source_filter";

export function parseSourceFilter(value: string | string[] | null | undefined): SourceFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "lichess" || raw === "chesscom" ? raw : "all";
}

/** Prisma `where` fragment for Game queries. Empty object means "all". */
export function gameSourceWhere(source: SourceFilter): { source?: "lichess" | "chesscom" } {
  return source === "all" ? {} : { source };
}
