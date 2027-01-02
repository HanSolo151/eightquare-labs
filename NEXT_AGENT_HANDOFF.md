# Next agent handoff

Updated: 2027-01-01

## Objective

Continue Phase 3 of the implementation prompt in `IMPLEMENTATION_HANDOFF.md`. The user has asked for a robust implementation, not a rewrite. Keep the anonymous diagnosis flag private/off and preserve the Google/email primary identity with Lichess linked as a chess account.

## Current implementation

- `lib/diagnosis/recompute.ts` is called by `/api/diagnosis`; the route only accepts a username and signs a server-recomputed insight. `scripts/test-phase3.ts` sends fabricated insight fields and verifies they do not make it into the signed token.
- `lib/lichess/fetchGames.ts` is the shared serialized Lichess client for sync and cloud eval. It requests export annotations on sync, honors a 60-second minimum after 429, and retries with bounded exponential backoff.
- `GameEval` now has `source` and optional `exportAnalysis`; `CriticalMoveEval` stores eval and source per critical ply. Migrations 005–007 add these fields/tables.
- `/api/eval/resolve` requires an authenticated user with a verified linked Lichess account and an existing `FlaggedMove`. It resolves cloud → export → server Stockfish and persists the result. Stockfish fallback is limited to the requested move and capped at two concurrent engines per process.
- `VanityEvaluationJob` no longer runs Stockfish through an entire game. It uses a full saved eval when available and only deepens existing/new player flags. Export-only/partial eval rows are skipped so they are not counted as fully evaluated and do not suppress the browser deep-eval path.
- Moment share and OG routes use persisted server-side game/flag data; they do not render client-asserted diagnosis claims. Any future diagnosis share artifact must use `recomputeDiagnosis`.
- Full details and earlier product decisions are in `IMPLEMENTATION_HANDOFF.md`.

## Highest-priority follow-up

Verify `lib/lichess/exportAnalysis.ts` against an analysis-rich game from a controlled linked account. It currently treats the export's per-ply score as a post-move snapshot and pairs entries `ply - 1` and `ply` (white-perspective scores converted to mover perspective). That alignment and the `best` field alignment need live confirmation before relying on export-backed critical evals. The first ply has no prior snapshot and intentionally falls through to cloud eval or Stockfish.

Then, using a controlled verified Lichess-linked local account, exercise all three resolver tiers:

1. Cloud hit returns and persists `lichess_cloud` without Stockfish.
2. Cloud miss with usable export annotations returns and persists `lichess_export`.
3. Cloud/export miss evaluates only the flagged move and persists `server_stockfish`.

Also run one queue job with a complete saved eval and confirm only candidate/flagged player plies receive deeper server searches. Confirm an export-only incomplete row does not mark the game as evaluated or prevent browser deep evaluation.

## Validation already completed

- `npx tsc --noEmit` passed.
- `npm run test:cheap-signals` passed.
- `npx tsx scripts/test-phase3.ts` passed. It covers forged diagnosis input, export score perspective, cloud priority/no Stockfish on a cloud hit, and Stockfish fallback source.
- `npm run build` passed after the final export-analysis and queue guard changes.
- `npm run lint` has six existing warnings and no new warnings.
- 27 migrations are applied to local PostgreSQL at `127.0.0.1:5433`; `prisma migrate status` reported up to date.
- Local Next dev server is running at `http://localhost:3000` (session may no longer be alive when you start; check first).

## Workspace cautions

- The working tree is intentionally dirty from earlier phases. Do not reset, clean, or revert files wholesale. Inspect diffs before changing shared files.
- Do not use Docker. Local DB credentials live in ignored `.env.local`; never print them or run local migrations against hosted URLs from `.env`.
- Offline research scripts under `scripts/` still call `lib/eval/evaluateServerGame.ts`. Production API and queue paths do not. Keep this distinction explicit if reviewing the “no full-game server eval” acceptance wording.
- Do not run tests against accounts the user does not control. For live Lichess acceptance, use the user’s linked account deliberately or a throwaway controlled account.
- Do not flip `ANONYMOUS_DIAGNOSIS_ENABLED` in production. Concierge feedback and an explicit decision remain gating items.

## Useful files

- Diagnosis recompute: `lib/diagnosis/recompute.ts`
- Claim endpoint: `app/api/diagnosis/route.ts`
- Shared Lichess client: `lib/lichess/fetchGames.ts`
- Export parser: `lib/lichess/exportAnalysis.ts`
- Eval resolver: `app/api/eval/resolve/route.ts`
- Resolver priority helper: `lib/eval/resolveCriticalMove.ts`
- Critical Stockfish concurrency gate: `lib/eval/criticalStockfishSlots.ts`
- Queue: `lib/matching/vanityEvaluationQueue.ts`
- Browser deep-eval persistence: `app/api/eval/push/route.ts`
- Test: `scripts/test-phase3.ts`
- Product handoff: `IMPLEMENTATION_HANDOFF.md`
