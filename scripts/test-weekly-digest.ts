import { buildWeeklyDigest, createUnsubscribeToken, verifyUnsubscribeToken } from "../lib/email/weeklyDigest";
process.env.AUTH_SECRET = "weekly-digest-test-secret";
const digest = buildWeeklyDigest({ username: "Ari", whatChanged: { state: "claim", flagType: "decision_error", label: "missed forks", windowDays: 14, priorCount: 4, recentCount: 0, recentWindowGames: 12, priorWindowGames: 11, sampleGames: 11, sampleTarget: 10, recurringPatternCount: 2, replacementLabel: null }, resolvedThisWeek: 3, nextAction: { gameId: "game_1", ply: 12, san: "Nf3", severity: "major" }, unsubscribeUrl: "https://example.test/unsub", appUrl: "https://example.test" });
if (!digest.text.includes("missed forks") || !digest.text.includes("3 flagged") || !digest.html.includes("/dashboard/games/game_1/ghost?ply=12")) throw new Error("digest content assembly failed");
const token = createUnsubscribeToken("user_1", 1000);
if (verifyUnsubscribeToken(token, 1001) !== "user_1" || verifyUnsubscribeToken(`${token}x`, 1001) !== null) throw new Error("unsubscribe token validation failed");
console.log("weekly digest assembly and unsubscribe token passed");
