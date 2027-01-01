# Interface guide

## Idea

A tournament table: a grey room, a green vinyl board, green baize. Red belongs to the clock flag. It marks a flagged move, high severity or a loss, and is not used for decoration.

## Flow

```
Entry (/) ── Lichess sign-in or demo ──> Home
Home ── "the position that cost you most" ──> Game review, at that move
Game review ── replay the moment ──> Replay ── compare your move ──> Spar against Maia
Games ── filter by phase and size ──> Game review
Practice ── Daily puzzle · Openings · Form
Signature ── Overview · Patterns · Rivalries · Records · Style match
Account ── Sync games · Analyse games · Game sources · Theme · Sign out
```

One action on each screen is primary. Every flagged move, wherever it is listed, opens the board at that move.

## Screens

```
Desktop (sidebar)                     Phone (bottom bar)
+--------+--------------------------+ +----------------+
| Home   | Title                    | | Title          |
| Games  | +----------+ +---------+ | | +------------+ |
| Practice | | board  | | detail  | | | |   board    | |
| Signature| |        | | actions | | | +------------+ |
|        | +----------+ +---------+ | | strip          |
|        | game strip               | | detail         |
| you    |                          | | [H][G][P][S]   |
+--------+--------------------------+ +----------------+
```

- The sidebar shows from 64rem. Below that the bottom bar takes over.
- A phone held sideways gets the two-column layout, with the board sized to the screen height (`board-fit`).
- All sizes are in rem and the root size grows with the window, so large displays scale up as a whole.

## Tokens

Defined in `app/globals.css`, with light and dark values.

| Token | Use |
| --- | --- |
| `paper`, `sheet`, `well` | Page, raised surface, inset surface |
| `ink`, `ink-2`, `ink-3` | Main text, supporting text, small notes |
| `baize` | Actions and selection |
| `flag` | Flagged move, high severity, loss |
| `warn` | Medium severity, problems |
| `steel` | Low severity, Stockfish |
| `plum` | Maia |

Type is Archivo throughout. The `.notation` class uses its narrow cut for moves and numbers.

## Shared parts

- `components/ui/GameStrip.tsx`: a whole game as one line, with a flag on every costly move.
- `components/ui/Overlay.tsx`: every dialog. Escape closes it and focus stays inside.
- `components/ui/BoardTransition.tsx`: the board moves from Home into the review instead of reloading.
- `components/board3d/`: the 3D board. It loads only when shown, and falls back to the flat board without WebGL.

## Motion

Motion shows where something came from or what changed. With reduced motion switched on, pieces jump to their squares and the opening game does not play by itself.

## Keys in game review

Left and right step through moves, Home and End jump to the ends, F and Shift+F go to the next and previous flag.
