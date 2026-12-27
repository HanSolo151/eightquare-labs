"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useSyncExternalStore } from "react";
import type { SourceFilter } from "@/lib/dashboard/sourceFilter";

const COOKIE_NAME = "8sq_source_filter";
const OPTIONS: { value: SourceFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "lichess", label: "Lichess" },
  { value: "chesscom", label: "Chess.com" },
];

function readCookieFilter(): SourceFilter {
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]*)`));
  const value = match?.[1];
  return value === "lichess" || value === "chesscom" ? value : "all";
}

const emptySubscribe = () => () => {};

/**
 * 3-state segmented control persisted in `?source=` and the
 * `8sq_source_filter` cookie so server components and API routes agree.
 * The active value is derived: `?source=` wins, then the cookie.
 */
export default function SourceFilterToggle({
  boundProviders,
}: {
  boundProviders: { lichess: boolean; chesscom: boolean };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const param = searchParams.get("source");
  const value: SourceFilter =
    param === "lichess" || param === "chesscom" || param === "all"
      ? param
      : mounted
        ? readCookieFilter()
        : "all";

  const select = useCallback(
    (next: SourceFilter) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "all") params.delete("source");
      else params.set("source", next);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      document.cookie = `${COOKIE_NAME}=${next}; path=/; max-age=31536000; samesite=lax`;
    },
    [router, pathname, searchParams]
  );

  return (
    <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1 text-[11px] backdrop-blur-sm" role="group" aria-label="Game source filter">
      {OPTIONS.map((option) => {
        const unbound =
          (option.value === "lichess" && !boundProviders.lichess) ||
          (option.value === "chesscom" && !boundProviders.chesscom);
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={unbound}
            title={unbound ? "+ Connect this platform in Accounts to enable" : undefined}
            onClick={() => select(option.value)}
            className={`rounded-full px-3 py-1 transition ${
              active
                ? "bg-white/15 text-white"
                : unbound
                  ? "cursor-not-allowed text-neutral-700"
                  : "text-neutral-400 hover:text-white"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
