import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getSkillMapGames } from "@/lib/skillmap/timeline";
import { NODE_BY_ID, type NodeId, type SkillMapFlag } from "@/lib/skillmap/nodes";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";

function relevantFlag(nodeId: NodeId, flag: SkillMapFlag, playerColor: string, moveCount: number): boolean {
  if (flag.color !== playerColor) return false;
  if (nodeId === "tactics") return flag.mateBefore !== null || flag.mateAfter !== null || (flag.cpLoss ?? 0) >= 300;
  if (nodeId === "time") return flag.clockRemainingSec < 30;
  if (nodeId === "endgame") return moveCount >= 80;
  if (nodeId === "opening") return moveCount >= 30;
  return true;
}

export default async function SkillMapNodePage({ params, searchParams }: { params: Promise<{ nodeId: string }>; searchParams: Promise<{ index?: string }> }) {
  const [{ nodeId }, query, userId] = await Promise.all([params, searchParams, auth().then((session) => getSessionUserId(session))]);
  if (!userId) redirect("/login");
  if (!(nodeId in NODE_BY_ID)) notFound();
  const node = NODE_BY_ID[nodeId as NodeId];
  const allGames = await getSkillMapGames(userId);
  const rawIndex = query.index && /^\d+$/.test(query.index) ? Number(query.index) : allGames.length - 1;
  const endIndex = Math.max(0, Math.min(allGames.length - 1, Number.isSafeInteger(rawIndex) ? rawIndex : allGames.length - 1));
  const games = allGames.slice(Math.max(0, endIndex - 29), endIndex + 1).reverse();
  const filtered = games.flatMap((game) => {
    const moves = Array.isArray(game.moves) ? game.moves : [];
    const flags = game.flags.filter((flag) => relevantFlag(node.id, flag, game.playerColor, moves.length));
    return flags.length
      ? flags.map((flag) => ({ game, ply: flag.ply, flag }))
      : [];
  });

  return <div className="space-y-5 pb-12">
    <Link href="/dashboard/progress" className="text-xs text-mute hover:text-ink">← Back to your skill map</Link>
    <PageHeader eyebrow="Skill map" title={`${node.label} practice`} description="Pick a saved position to replay, or open one of the games contributing to this node." />
    {filtered.length > 0 ? <div className="grid gap-3 sm:grid-cols-2">
      {filtered.slice(0, 30).map(({ game, ply, flag }) => <Card key={`${game.id}:${ply}`}>
        <p className="text-sm font-medium text-ink">vs {game.opponentUsername}</p>
        <p className="mt-1 text-xs capitalize text-ink-3">{flag.severity} · move {Math.floor(ply / 2) + 1}{flag.cpLoss === null ? "" : ` · ${Math.round(flag.cpLoss)} cp loss`}</p>
        <Link href={`/dashboard/games/${encodeURIComponent(game.id)}/ghost?ply=${ply}`} className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-baize hover:text-ink">Open this drill →</Link>
      </Card>)}</div> : <div className="grid gap-3 sm:grid-cols-2">
      {games.filter((game) => node.id === "endgame" ? (Array.isArray(game.moves) && game.moves.length >= 80)
        : node.id === "opening" ? (Array.isArray(game.moves) && game.moves.length >= 30)
        : node.id === "time" ? Array.isArray(game.clocks)
        : true).slice(0, 30).map((game) => <Card key={game.id}>
          <p className="text-sm font-medium text-ink">{game.openingName ?? "Saved game"}</p>
          <p className="mt-1 text-xs text-ink-3 capitalize">{game.result} · {Array.isArray(game.moves) ? Math.ceil(game.moves.length / 2) : 0} moves · vs {game.opponentUsername}</p>
          <Link href={`/dashboard/games/${encodeURIComponent(game.id)}`} className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-baize hover:text-ink">Open game →</Link>
        </Card>)}
    </div>}
  </div>;
}
