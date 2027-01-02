# Product loop implementation handoff

Updated: 2027-01-02

## Decisions

- Google/email remains the primary EightSquare identity. Lichess is a linked chess account. Anonymous diagnosis sign-in uses Google/email first, then sends the player to `/claim/diagnosis` to connect the Lichess account named in the signed claim.
- Anonymous diagnosis submits only a username. The server fetches public Lichess NDJSON, normalizes games, computes the seven cheap signals, and signs the selected insight plus compact analytics metadata. This avoids inconsistent browser-to-Lichess requests and makes the durable claim server-authoritative. The browser sends `anonymous_diagnosis.run` to the analytics route; that route verifies the signed diagnosis cookie and derives the stored properties from it.
- `lib/diagnosis/recompute.ts` is the shared server calculation entry point. Claim signing recomputes the canonical insight with the single `normalizeLichessGames`, `computeCheapSignals`, and `selectDiagnosisInsight` implementation. It ignores client-asserted insight fields. Sync and claim use the same serialized Lichess request client; sync does not need to persist diagnosis claims.
- Claim-token signing now uses server-recomputed diagnosis data. Any Phase 4 share artifact must also read from server-recomputed diagnosis data, never a client-asserted one. The client may still compute a disposable dashboard preview if the product needs it; it must not be used for durable or shareable claims.
- The first login from an anonymous diagnosis returns to `/claim/diagnosis` and shows the saved insight. The claim cookie is signed, HttpOnly, expires after 30 days, and contains the username, one compact insight, and compact game-count/signal-type metadata. It contains no game records.
- `/api/diagnosis` and `/` require `ANONYMOUS_DIAGNOSIS_ENABLED=1`. The public deployment stays off until the concierge test is complete. No Stockfish or evaluation endpoint is used by diagnosis.
- `VanityEvaluationJob` is the sole evaluation queue. Losses get higher priority while every game remains available to the existing evaluation and style-matching flow.
- The signed moment share page uses a signed, generated PNG route for Open Graph and Twitter cards.
- Moment page and OG image data come from `getMomentShareData` and persisted `FlaggedMove`/game records on the server. These artifacts do not accept or render diagnosis claims. Any future diagnosis share artifact must call `recomputeDiagnosis` and use its returned insight.
- Lichess requests share `lib/lichess/fetchGames.ts`'s process-wide serialized queue, request gap, and 429 cooldown. Sync now requests export annotations (`evals=true`) and stores their per-ply data separately in `GameEval.exportAnalysis`, leaving the browser's full-game `points` array shape untouched.
- `GameEval.source` records the full-record source (`unknown`, `lichess_export`, `browser_deep_stockfish`, `server_stockfish`, or `mixed`). `CriticalMoveEval` stores source per resolved critical move.
- Authed critical-move resolution order is cloud eval → Lichess per-ply export eval → server Stockfish. It requires the signed-in user to have a verified linked Lichess account and only accepts persisted flagged plies. Cloud/export misses use Stockfish on the before/after positions for that one move.
- Lichess API requests are serialized; 429 responses share the 60-second minimum cooldown and bounded exponential retries. On-demand Stockfish fallbacks are capped at two concurrent engines per process.
- The existing `VanityEvaluationJob` remains the queue. It no longer launches server Stockfish across a whole game; it derives flags from available complete evals and deepens only existing or newly flagged player moves. Browser deep evaluation remains full-game and unchanged.
- The production API and queue no longer use the full-game server evaluator. Manual/offline research scripts under `scripts/` still use `lib/eval/evaluateServerGame.ts`; they are not part of the deployed queue or request path.

## Local database

- Local development uses an isolated PostgreSQL 17 cluster on `127.0.0.1:5433`, configured only in ignored `.env.local`. The checked-in `.env` was not modified.
- All 29 migrations are applied locally, and `AnalyticsEvent` insert/read/delete was verified. Never run local migration commands against the hosted Supabase URLs in `.env`.

## Validation and acceptance status

- `npx tsc --noEmit`, `npm run test:cheap-signals`, and `npm run build` pass. `npm run lint` reports six existing warnings and no new warnings.
- Phase 3: `npx tsx scripts/test-phase3.ts` verifies a forged diagnosis POST cannot change the signed insight, per-ply export score perspective conversion, cloud-eval priority (no Stockfish call on a hit), and server Stockfish source on fallback. All 27 local migrations are applied; TypeScript and production build pass.
- The funnel was confirmed by the user end-to-end: the claim token survived OAuth, `auth.claimed` included `tokenPresent: true`, and the first logged-in screen showed the insight. A local headless pass also verified diagnosis, signed cookie, analytics, and sign-in redirect.
- Scheduled sync implementation can be verified in isolation. Live loss-tag acceptance requires a deliberately chosen account controlled by the tester; never seed data against strangers' accounts.
- Keep `ANONYMOUS_DIAGNOSIS_ENABLED=1` only in ignored local `.env.local` during development. Public flag activation remains gated on concierge feedback.

## Existing systems to extend

- Sync already queues all persisted games. Keep loss-first priority in the existing queue; do not build a parallel worker.
- `AutoSyncOnBind` remains the on-open sync trigger alongside the scheduler.
- `scripts/rotateOAuthTokens.ts` is an operator-run, one-time re-encryption utility used during `AUTH_SECRET` rotation. It is not a provider-token refresher and must not run as a scheduled-sync prelude. Lichess sync currently uses its public export endpoint.
- Future provider-token requirement: when Chess.com parity unfreezes, refresh expiring Chess.com provider tokens before that sync pipeline runs. This does not apply to Lichess public export and is not a Phase 2 action.
- `SparAttempt` stores `outcome`, `usedAssist`, and nullable `nextReviewAt`. Due reviews are read from the latest scheduled position attempt; retries are exposed on the result screen for `outcome === "loss" || usedAssist`.

## Still gated on

- Concierge feedback and an explicit decision before enabling anonymous diagnosis publicly.
- Live scheduled-sync acceptance using a controlled Lichess-linked account.
- Live critical resolver acceptance using a controlled verified Lichess-linked session, including one cloud hit, one export hit, and one Stockfish fallback.
- Confirm the Lichess per-ply export score alignment against an analysis-rich game from a controlled account before relying on export-backed critical evals in production.
- Lichess export analysis is not available for every game, and it has no initial-position eval. Export-only games therefore do not generate full-game flags server-side; browser deep evaluation remains the path that can create the first flags, after which the critical resolver can use cloud/export data or Stockfish for individual flagged moves.

## Phase 4 implementation

- Home's Post-Game Autopsy selects the newest of the user's latest 25 losses that has an unresolved player `FlaggedMove`. Within that game it chooses highest severity, then largest `cpLoss`. A position resolved through spar or a solved daily puzzle is excluded. The hero uses the persisted move, severity, explanation, and `getGhostMoment` position; its single replay CTA opens that exact game and ply. With no flagged move, the existing `Sync pending` state remains in the review queue.
- `WhatChangedCard` is directly below the autopsy hero and also remains on Signature. Its server data uses two disjoint rolling windows: the last 14 days and the prior 14 days. Both windows need at least 10 games for a confident comparison. Under 10 games in the account is `cold_start`; otherwise a window below 10 games, or no behavior meeting the recurrence threshold, is `insufficient`. A leak is `claim` only with at least three persisted player-flag instances in the prior window and zero in the recent window. When a different behavior has at least three recent instances, the state is `inverse` and names the most frequent replacement. Cold-start and insufficient states expose visible sample counts; the component does not calculate guards. `scripts/test-whatchanged.ts` covers the state guard.
- `PngDownloadButton` uses `html-to-image` to export the existing on-screen content. It is present on Ghost Replay (`moment`), Signature share card (`signature`), Style Match (`style_match`), AntiSignature (`antysignature`), and the autopsy hero (`autopsy`). Exported data comes from server-loaded persisted records or server-computed signals. Analytics accepts these event types through `/api/analytics`.
- A Playwright WebKit run at a mobile viewport produced a PNG blob and a successful download. This checks the package/browser path in mobile emulation; a physical iOS Safari session was not available.
- `npx tsc --noEmit`, full lint (six existing warnings, no new ones), `npm run test:cheap-signals`, `npx tsx scripts/test-phase3.ts`, and `npx next build` passed. The repository `npm run build` wrapper could not regenerate Prisma's Windows query engine because its rename was locked (`EPERM`); the Next production build itself compiled, type-checked, generated all pages, and completed.
- `npm run build` now runs `scripts/build.mjs`: it generates Prisma first, then builds Next. If Windows reports the known query-engine DLL rename lock and an existing generated Prisma client is present, it continues with that client and surfaces a warning; other generation errors still fail the build.

## Still gated on for public rollout / live acceptance

- Concierge feedback and an explicit decision before enabling anonymous diagnosis publicly. Keep `ANONYMOUS_DIAGNOSIS_ENABLED` off in production.
- Controlled linked-account acceptance for export-analysis ply alignment and all three critical resolver tiers. The Phase 4 build does not replace these live checks.
- A physical iOS Safari check for PNG downloads; the available mobile WebKit emulation passed.

## Phase 4 What Changed sample-window decision

- Use rolling 14-day windows (recent 14 days vs the previous 14 days) to match the weekly product cadence. `Game.lichessCreatedAt` supplies play time; `createdAt` is the fallback when play time is absent.
- Require at least 10 games in each window and at least three prior instances of the behavior before making a claim. Below 10 games total, show `cold_start`; otherwise failed sample guards show `insufficient` with both window counts.
- Do not change the 14-day windows in Phase 5 spar scheduling without aligning the scheduling sample-window decision with this rule.

## Phase 5 implementation

- `SparAttempt.nextReviewAt` stores the next review timestamp. Losses and assisted attempts schedule 3 days; a clean result after a miss schedules 7 days; subsequent clean results advance 14 then 30 days and cap at 30. Any later loss or assist resets to 3 days. Older position schedule rows are cleared when a new attempt is recorded. The due queue in Practice reads `nextReviewAt <= now` and links to the exact game and ply. `spar.retry.scheduled` records `{ positionId, nextReviewAt }` whenever an attempt sets a schedule.
- The retry result button is offered when the just-finished attempt is a loss or used an assist. Each start, including a retry, emits `spar.started`. Spar summary UI only shows position/sample counts; it makes no aggregate performance claim. Any future trend claim should use at least three instances and show sample counts below that threshold, following the Phase 4 guard philosophy.
- Mistake drills are a projection of persisted `FlaggedMove` data plus the matching persisted Phase 3 `CriticalMoveEval` from `getGhostMoment`. The drill contains the before-move position, played SAN/UCI, persisted engine better-move UCI, and the “Were you sure?” prompt. It does not launch fresh analysis.
- DailyPuzzle uses the highest-severity eligible unresolved player flag when that position is recognized as tactical (mate swing, or persisted better move that checks, captures, or promotes). Otherwise it preserves the prior cp-loss-ranked puzzle selection. The daily puzzle remains embedded on Home and linked from Practice; it is no longer a Practice subtab alongside Positions. It emits `daily_puzzle.started` on the first played move.
- `app/manifest.ts`, the install prompt, and `public/sw.js` provide the PWA shell. The service worker caches Next static assets and the Maia rapid model, and CacheStorage keeps the active persisted spar position for an installed session; sign-out clears its private cache. Cold offline reload of authenticated server-rendered dashboard routes is not guaranteed because those RSC responses are not cached.
- Signature 3D boards are dynamically imported only at widths of at least 768px. Mobile uses the 2D Chessground board. Chessground’s touch event handlers are present in the installed library; a real mobile browser interaction pass was unavailable in this session. The Phase 4 WebKit emulation and physical iOS Safari PNG limitation remain as previously recorded.
- `return.day7` is emitted from the authenticated Home data request on the first visit at least seven days after account creation. `User.day7RetentionTrackedAt` is the atomic once-only marker.
- Known product gap: mobile daily practice consumes flags created by browser deep evaluation; flag creation remains desktop-first until a mobile-friendly or export-based derivation path exists. Empty daily and Practice states say to run a game review on desktop. Consider mobile flag derivation in Phase 7/8 alongside the skill grid; it was not built in Phase 5.
- The two Phase 5 schema migrations (spar retest schedule and day-7 marker) are applied to the isolated local PostgreSQL database. The schedule unit check verifies intervals, resets, and retry filtering.
- Phase 5 validation passed: `npx tsc --noEmit`, `npm run lint` (six existing warnings, no errors), `npm run test:cheap-signals`, `npx tsx scripts/test-phase3.ts`, `npx tsx scripts/test-whatchanged.ts`, `npm run test:spar-schedule`, and `npm run build`.

## Phase 5 still gated on

- Concierge feedback and the explicit decision before enabling anonymous diagnosis publicly. Keep `ANONYMOUS_DIAGNOSIS_ENABLED` off in production.
- Controlled linked-account verification for export-analysis ply alignment and all three critical resolver tiers.
- Physical iOS Safari PNG download acceptance. WebKit emulation passed; no physical iOS device was available.
- Phone-size drag/tap interaction with a signed-in flagged position in a real browser. Code inspection confirms Chessground touch handlers and the mobile UI uses the responsive 2D board, but no local browser session was available for this pass.

## Phase 6 implementation

- `LeftRail` now has Home, Progress, Games, and Practice at both desktop and mobile widths. Signature, rivalry, trend, record, and style-match routes are reachable from the secondary Progress links. No route was removed.
- The `/dashboard/progress` landing page is the skill-map home. The existing Practice/openings route remains reachable from Progress and keeps Practice semantics in the rail.

## Phase 7 implementation

### 7a schema and node scores

- `Game.userRatingAtTime` is populated on new Lichess sync records from the user's side rating. The `20270103000000_add_user_rating_at_time` migration is applied locally. `scripts/backfill-user-ratings.ts` fills missing ratings for the controlled linked Lichess account named by `TEST_LICHESS_USERNAME`, paginating through the serialized shared `fetchGames` queue.
- The six pure node definitions are in `lib/skillmap/nodes.ts`: accuracy uses allowed source-tagged eval points and mean user-move centipawn loss; blunders weights minor/low=1, medium=3, major/high=5 per game; tactics counts mate swing or at least 300 cp loss; time counts losing games with a player clock under 30 seconds; opening uses outcome for games with 15+ moves; endgame uses outcome for games reaching move 40.
- The guards are 5 evaluated games for accuracy, 5 games for blunders and tactics, 10 games with clock/flag signal for time, 10 games with 15+ moves for opening, and 5 games with 40+ moves for endgame. Scores below guard are null. Every formula and guard has fixture coverage in `scripts/test-skillmap.ts`.

### 7b timeline

- `lib/skillmap/timeline.ts` builds up to 10 evenly spaced history keyframes, one per game when the history is shorter. Each keyframe uses up to 30 games ending at its index. Current scores use the most recent 30. Rating labels come from `Game.userRatingAtTime`.
- Per-user game reads are cached with Next `unstable_cache` for 300 seconds. The authenticated `/api/skillmap/timeline` route and the server-rendered Progress page share the same function. Timeline selection, rolling windows, rating propagation, and current/latest equivalence are covered in `scripts/test-skillmap-timeline.ts`.

### 7c and 7d skill map UI

- The Progress page has a six-axis 2D radar/card grid, per-node sample counts, rating/date slider labels, latest-frame default, and discrete scrubbing. The grid is the mobile default; users can toggle to 3D and the choice persists for the session.
- Desktop defaults to a dynamically imported React Three Fiber map with six hexagonal neuron nodes, score-driven position/size/HSL, adjacent similarity edges, orbit controls, node links, rating/date label, and a 600 ms Play tour. Reduced-motion disables the tour and applies immediate score transitions. Both views show an empty state below five saved games.
- Node links carry the selected history index. `/dashboard/skillmap/[nodeId]` uses that same 30-game window and opens matching saved flagged positions, or a filtered game list when there is no suitable flag.
- The pure grid and timeline behavior is covered by `scripts/test-skillmap-grid.ts` and `scripts/test-skillmap-timeline.ts`. Browser specs exist in `e2e/skillmap.spec.ts`; they were skipped in this session because no controlled `E2E_STORAGE_STATE`/`E2E_SKILLMAP_READY` was supplied.

## Phase 8 implementation

- `User.plan` already existed with default `free`. Stripe customer/subscription IDs and digest unsubscribe timestamp were added in migrations `20270103000100_add_stripe_customer_fields` and `20270103000200_add_digest_unsubscribe`. All 32 migrations are now applied locally and migration status is clean.
- Free accounts have one UTC-day spar start, a seven-day game archive, no scheduled retests, and a locked longitudinal What Changed card. Pro accounts get unlimited spars, full archive, retests, and weekly digest. Auto-sync and the documented never-gated product surfaces remain open. The helper `requirePro(feature)` and pure limit predicates live under `lib/billing`.
- Stripe Checkout and webhook routes support checkout completion, subscription update/deletion, and raw-body signature verification. The requested Customer Portal route and in-app upgrade/manage surface are present. Configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `STRIPE_PRO_PRICE_ID` before live billing checks. Mocked transition checks are in `scripts/test-billing-webhook.ts`.
- Resend digest assembly includes What Changed state, weekly resolved-position count, the highest-severity unresolved position, and signed unsubscribe link. The authenticated Vercel cron route runs Sundays at 06:00 UTC; `scripts/send-weekly-digest.ts` can invoke a configured protected cron URL. Configure `RESEND_API_KEY`, `RESEND_FROM`, and `CRON_SECRET` before sending. No email was sent during this implementation pass.
- Gate predicates, Stripe transitions, digest content, and token validation pass `scripts/test-billing-gate.ts`, `scripts/test-billing-webhook.ts`, and `scripts/test-weekly-digest.ts`.

## Verification automation and current readiness

- Run the full local suite with `powershell -ExecutionPolicy Bypass -File scripts/run-verification.ps1`. Individual commands are also exposed in `package.json` for node scores/timeline/grid, billing, digest, ply alignment, resolver tiers, diagnosis quality, desktop/mobile Playwright, typecheck, lint, and build.
- `scripts/test-ply-alignment.ts` only needs the public controlled account name in `TEST_LICHESS_USERNAME`. `scripts/test-resolver-tiers.ts` additionally requires that account to be linked and verified in the isolated local database. Neither ran: `TEST_LICHESS_USERNAME` was unset. Rating backfill also remains unrun for the same missing controlled-account input.
- Diagnosis quality report on the local database: **0 diagnoses, 0 claimed, 0 distinct users named a mistake** for the last 30 days. Result: **HOLD**, 3 more distinct users required.
- Desktop and mobile Playwright commands ran. The desktop skill-map case and all five mobile cases were skipped because no controlled storage state/route/square inputs were provided. Physical iOS Safari remains unverified.
- `npx tsc --noEmit` passes. `npm run lint` passes with the six pre-existing warnings and no new warnings. Skill-map, billing, digest, cheap-signal, Phase 3, What Changed, and spar schedule unit checks pass. `npm run build` passes after compiling and generating all routes.
- Public launch remains gated on the concierge result, controlled-account ply alignment/resolver tiers and rating backfill, real authenticated mobile/PWA checks, physical iOS PNG acceptance, and live Stripe/Resend configuration tests. Keep the production flag off until the metric and explicit decision are satisfied. The exact operator line when ready is: `ANONYMOUS_DIAGNOSIS_ENABLED=1`.
