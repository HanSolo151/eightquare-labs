/**
 * Demo mode replaces the database with sample games held in memory, so the
 * whole app can be opened without Postgres or a Lichess login. It is off
 * unless DEMO_LOGIN=1 is set, and while it is on no real account is reachable.
 */
export const isDemoMode = process.env.DEMO_LOGIN === "1";
export const DEMO_USER_ID = "demo";
export const DEMO_USERNAME = "demo_player";
