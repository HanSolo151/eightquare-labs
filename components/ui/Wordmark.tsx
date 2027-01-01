/** Two files of four squares: the eight squares in the name. */
export default function Wordmark({ className }: { className?: string }) {
  return <span className={["inline-flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight text-ink", className].filter(Boolean).join(" ")}>
    <svg aria-hidden="true" viewBox="0 0 8 16" className="h-6 w-3 shrink-0">
      {Array.from({ length: 8 }, (_, index) => {
        const column = index % 2;
        const row = Math.floor(index / 2);
        return <rect key={index} x={column * 4} y={row * 4} width="4" height="4" fill={(column + row) % 2 ? "var(--board-light)" : "var(--baize)"} />;
      })}
    </svg>
    EightSquare
  </span>;
}
