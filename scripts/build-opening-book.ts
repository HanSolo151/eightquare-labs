/**
 * Builds lib/openings/openingBook.json + ecoNames.json from the lichess-org
 * chess-openings TSVs (a.tsv–e.tsv). Each row is `eco<TAB>name<TAB>pgn`.
 *
 * The book maps every UCI prefix of every known line to the most specific
 * opening name available at that length, so classifyOpening() can name a
 * game from its moves alone — needed for Chess.com PGNs, which carry an ECO
 * code but no Opening header.
 *
 * Run: npx tsx scripts/build-opening-book.ts <dir-with-a..e.tsv>
 */
import { Chess } from "chess.js";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const TSV_DIR = process.argv[2] ?? "opening-tsv";
const OUT_DIR = join(__dirname, "..", "lib", "openings");

type Row = { eco: string; name: string; san: string[] };

const rows: Row[] = [];
for (const file of ["a", "b", "c", "d", "e"]) {
  const text = readFileSync(join(TSV_DIR, `${file}.tsv`), "utf8");
  for (const line of text.split("\n").slice(1)) {
    if (!line.trim()) continue;
    const [eco, name, pgn] = line.split("\t");
    if (!eco || !name || !pgn) continue;
    rows.push({ eco: eco.trim(), name: name.trim(), san: pgn.trim().split(/\s+/) });
  }
}

// Shorter lines first so the most general name claims a shared prefix;
// longer rows only add prefixes no shorter row already claimed.
rows.sort((a, b) => a.san.length - b.san.length || a.name.length - b.name.length);

const book = new Map<string, string>();
const ecoNames = new Map<string, string>();
let failures = 0;

for (const row of rows) {
  // Rebuild SAN tokens into a legal move sequence. TSV pgn columns contain
  // full movetext ("1. d4 Nf6 2. c4"), so strip move numbers and let
  // chess.js parse the SAN list directly.
  const chess = new Chess();
  const uci: string[] = [];
  let ok = true;
  for (const token of row.san) {
    const san = token.replace(/^\d+\.+$/, "").replace(/[{}()#?!]+$/, "");
    if (!san) continue;
    try {
      const move = chess.move(san);
      if (!move) { ok = false; break; }
      uci.push(move.from + move.to + (move.promotion ?? ""));
    } catch {
      ok = false;
      break;
    }
  }
  if (!ok || uci.length === 0) { failures++; continue; }

  if (!ecoNames.has(row.eco) || row.name.length < ecoNames.get(row.eco)!.length) {
    ecoNames.set(row.eco, row.name);
  }

  let prefix = "";
  for (const moveUci of uci) {
    prefix += moveUci;
    if (!book.has(prefix)) book.set(prefix, row.name);
  }
}

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, "openingBook.json"), JSON.stringify(Object.fromEntries(book)));
writeFileSync(join(OUT_DIR, "ecoNames.json"), JSON.stringify(Object.fromEntries([...ecoNames].sort())));
console.log(`rows=${rows.length} failures=${failures} bookKeys=${book.size} ecos=${ecoNames.size}`);
