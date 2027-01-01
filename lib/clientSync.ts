// Client-side driver for POST /api/sync. Each request persists at most one
// historical batch server-side, so callers loop to drain the backfill while
// keeping every request short enough for serverless limits.

export interface SyncBatchSummary {
  synced: number;
  complete: boolean;
}

export async function runSyncBatches(maxBatches = 8): Promise<SyncBatchSummary> {
  let synced = 0;
  let complete = true;
  for (let batch = 1; batch <= maxBatches; batch++) {
    const response = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force: true, skipIncremental: batch > 1 }),
    });
    const payload = (await response.json()) as {
      synced?: number;
      historyBackfillComplete?: boolean;
      skipped?: boolean;
      error?: string;
    };
    if (!response.ok) throw new Error(payload.error ?? `Sync failed (${response.status})`);
    synced += payload.synced ?? 0;
    complete = payload.historyBackfillComplete ?? true;
    if (payload.skipped || complete) break;
  }
  return { synced, complete };
}
