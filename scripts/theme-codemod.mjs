// One-shot theme codemod: migrates hardcoded dark-only Tailwind classes to
// semantic theme tokens (paper/card/panel/ink/mute/faint/line/gold/pos/neg/info/accent2).
// Run: node scripts/theme-codemod.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components", "lib"];
const EXTS = new Set([".ts", ".tsx"]);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) yield* walk(p);
    else if (EXTS.has(p.slice(p.lastIndexOf(".")))) yield p;
  }
}

const SEM = { emerald: "pos", rose: "neg", sky: "info", violet: "accent2" };

const rules = [
  // --- semantic 300-shade tokens (border/bg/text with or without alpha) ---
  [/-emerald-300\b/g, "-pos"],
  [/-rose-300\b/g, "-neg"],
  [/-sky-300\b/g, "-info"],
  [/-violet-300\b/g, "-accent2"],
  // light text shades of semantics -> readable theme-aware text color
  [/text-emerald-(100|200|400|500)\b/g, "text-pos"],
  [/text-rose-(100|200|400|500)\b/g, "text-neg"],
  [/text-sky-(100|200|400|500)\b/g, "text-info"],
  [/text-violet-(100|200|400|500)\b/g, "text-accent2"],

  // --- amber -> gold (text first so it lands on gold-ink, not gold) ---
  [/text-amber-\d{3}\b/g, "text-gold-ink"],
  [/-amber-300\b/g, "-gold"],
  [/-amber-200\b/g, "-gold"],
  [/-amber-400\b/g, "-gold"],

  // --- white alpha borders/divides/rings/outlines ---
  [/((?:border|divide|ring|outline)-)white\/(?:\[([\d.]+)\]|(\d+))/g,
    (m, p, a, b) => {
      const v = Number(a ?? b) < 1 ? Number(a ?? b) * 100 : Number(a ?? b);
      return `${p}${v <= 12 ? "line" : "line-strong"}`;
    }],
  [/\bborder-white\b(?!\/|-)/g, "border-line-strong"],
  [/\bdivide-white\b(?!\/|-)/g, "divide-line"],
  [/\bring-white\b(?!\/|-)/g, "ring-line"],
  [/\boutline-white\b(?!\/|-)/g, "outline-ink"],

  // --- white alpha backgrounds ---
  [/bg-white\/(?:\[([\d.]+)\]|(\d+))/g,
    (m, a, b) => {
      const v = Number(a ?? b) < 1 ? Number(a ?? b) * 100 : Number(a ?? b);
      return `bg-${v <= 4 ? "card" : "panel"}`;
    }],
  // gradient stops
  [/(from|via|to)-white\//g, "$1-ink/"],

  // --- neutral text ---
  [/text-neutral-(50|100|200)\b/g, "text-ink"],
  [/text-neutral-300\b/g, "text-ink/70"],
  [/text-neutral-(400|500|600)\b/g, "text-mute"],
  [/text-neutral-(700|800|900|950)\b/g, "text-faint"],

  // --- neutral surfaces ---
  [/bg-neutral-950\b/g, "bg-paper"],
  [/bg-neutral-(700|800|900)\b/g, "bg-panel"],
  [/border-neutral-(700|800|900)\b/g, "border-line"],
  [/divide-neutral-(700|800|900)\b/g, "divide-line"],

  // --- black / dark hex grounds ---
  [/bg-black\b/g, "bg-paper"],
  [/bg-\[#0[0-9a-fA-F]{5}\]/g, "bg-paper"],
  [/bg-\[#171719\]/g, "bg-card"],
  [/text-white\b/g, "text-ink"],
];

let touched = 0;
const changedFiles = [];
for (const root of ROOTS) {
  for (const file of walk(root)) {
    const src = readFileSync(file, "utf8");
    let out = src;
    for (const [re, rep] of rules) out = out.replace(re, rep);
    if (out !== src) {
      writeFileSync(file, out);
      touched++;
      changedFiles.push(file);
    }
  }
}
console.log(`rewrote ${touched} files`);
console.log(changedFiles.join("\n"));
