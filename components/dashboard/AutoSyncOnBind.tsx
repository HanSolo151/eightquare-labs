"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { runSyncBatches } from "@/lib/clientSync";

const MAX_AUTO_SYNC_BATCHES = 8;

/**
 * Kicks off game-history sync the moment a chess account is bound (the OAuth
 * callback lands with ?bound=...) or whenever a verified account still has
 * backfill remaining. Syncing enqueues every stored game for engine eval, so
 * flags start appearing as the eval queue drains — no user action needed.
 * State is persisted server-side per account, so unfinished backfills simply
 * resume on the next dashboard visit.
 */
export default function AutoSyncOnBind({ needed }: { needed: boolean }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    const justBound = searchParams.get("bound");
    if (!justBound && !needed) return;
    ran.current = true;
    void (async () => {
      try {
        await runSyncBatches(MAX_AUTO_SYNC_BATCHES);
      } catch {
        // Sync failures surface on the games page SyncPanel; don't block the UI.
      }
      router.refresh();
      if (justBound) window.history.replaceState(null, "", window.location.pathname);
    })();
  }, [needed, router, searchParams]);

  return null;
}
