import BoardTransition from "@/components/ui/BoardTransition";

/** Same frame as the review screen, so nothing shifts when the game arrives. */
export default function GameFallback() {
  return <div aria-busy="true" role="status" className="space-y-6">
    <div className="space-y-3"><div className="h-9 w-72 max-w-full rounded-md bg-ink/10" /><div className="h-5 w-full max-w-md rounded bg-ink/[0.06]" /></div>
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-6 wide:grid-cols-[minmax(0,1fr)_minmax(18rem,25rem)] short:gap-x-6">
      <div className="board-fit flex gap-2.5">
        <div className="w-3 shrink-0 rounded-sm bg-ink/10" />
        <BoardTransition><div className="board-blank aspect-square min-w-0 flex-1 rounded-lg" /></BoardTransition>
      </div>
      <div className="space-y-6"><div className="h-11 rounded-md bg-ink/[0.06]" /><div className="h-16 rounded-sm bg-ink/[0.06]" /><div className="h-32 rounded-md bg-ink/[0.04]" /></div>
    </div>
    <span className="sr-only">Loading the game</span>
  </div>;
}
