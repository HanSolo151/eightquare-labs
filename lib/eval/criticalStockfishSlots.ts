const MAX_CONCURRENT_CRITICAL_SEARCHES = 2;
let active = 0;
const waiters: Array<() => void> = [];

/** Keeps on-demand fallback work from starting an unbounded number of engines in one process. */
export async function acquireCriticalStockfishSlot(): Promise<() => void> {
  if (active >= MAX_CONCURRENT_CRITICAL_SEARCHES) {
    await new Promise<void>((resolve) => waiters.push(resolve));
  }
  active++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    active--;
    waiters.shift()?.();
  };
}
