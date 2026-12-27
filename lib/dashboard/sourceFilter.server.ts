import { cookies } from "next/headers";
import { parseSourceFilter, SOURCE_COOKIE, type SourceFilter } from "@/lib/dashboard/sourceFilter";

/**
 * Resolves the active source filter. `?source=` wins; otherwise the
 * `8sq_source_filter` cookie set by SourceFilterToggle is used.
 * Server-only — do not import from client components.
 */
export async function resolveSourceFilter(searchParamsValue?: string | string[] | null): Promise<SourceFilter> {
  const fromParams = parseSourceFilter(searchParamsValue);
  if (fromParams !== "all") return fromParams;
  const store = await cookies();
  return parseSourceFilter(store.get(SOURCE_COOKIE)?.value);
}
