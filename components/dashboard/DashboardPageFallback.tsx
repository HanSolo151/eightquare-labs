export default function DashboardPageFallback() {
  return (
    <div aria-busy="true" className="space-y-6 pb-12" role="status" aria-label="Loading dashboard page">
      <div className="animate-pulse border-b border-line pb-6">
        <div className="h-3 w-28 rounded-full bg-panel" />
        <div className="mt-4 h-8 w-64 max-w-full rounded-full bg-panel" />
        <div className="mt-3 h-4 w-full max-w-xl rounded-full bg-panel" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-36 animate-pulse rounded-2xl border border-line bg-card" />
        <div className="h-36 animate-pulse rounded-2xl border border-line bg-card" />
      </div>
      <span className="sr-only">Loading page content…</span>
    </div>
  );
}
