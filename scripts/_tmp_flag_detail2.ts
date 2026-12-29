import { prisma } from "../lib/prisma";
function mover(cp:number|null,mate:number|null){ if(cp!==null&&Number.isFinite(cp))return cp; if(mate===null||!Number.isFinite(mate))return null; const d=Math.min(Math.abs(mate),999); return mate>0?100000-d:-100000+d; }
function persp(score:number|null,ply:number,color:string){ if(score===null)return null; const moverColor=ply%2===0?"white":"black"; const s=moverColor===color?score:-score; return s; }
async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  const flags = await prisma.flaggedMove.findMany({
    where: { game: { userId: user!.id } },
    include: { game: { select: { opponentUsername: true, result: true, playerColor: true, lichessGameId: true, eval: { select: { points: true } } } } },
    orderBy: { gameId: "asc" },
  });
  for (const f of flags) {
    const pts = ((f.game.eval?.points ?? []) as Array<{ply:number;cpBefore:number|null;cpAfter:number|null;mateBefore:number|null;mateAfter:number|null}>).sort((a,b)=>a.ply-b.ply);
    const color = f.game.playerColor;
    const seq = pts.filter(p=>p.ply>=f.ply-4&&p.ply<=f.ply+10).map(p=>{
      const b=mover(p.cpBefore,p.mateBefore), a=mover(p.cpAfter,p.mateAfter);
      return `p${p.ply}:${persp(b,p.ply,color)===null?"?":(persp(b,p.ply,color)!/100).toFixed(1)}→${persp(a,p.ply,color)===null?"?":(persp(a,p.ply,color)!/100).toFixed(1)}`;
    });
    console.log(`${f.game.opponentUsername} ${f.game.result} ${color} | ${f.flagType} ply${f.ply} ${f.san} cpLoss=${f.cpLoss} | ${seq.join(" ")}`);
  }
}
main().finally(() => prisma.$disconnect());
