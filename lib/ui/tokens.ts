/**
 * Dashboard token decisions (2026-12, instrument pass):
 * - primary / amber: primary actions and the active navigation state.
 * - positive / emerald: wins, improvements, and successful actions.
 * - negative / rose: losses, blunders, and warnings.
 * - info / sky: neutral information and supporting highlights.
 * - accentSecondary / violet: opponent-matched and mimic badges only.
 * All semantic surfaces use border-300/25, bg-300/10, text-100, hover bg-300/15.
 * Cinematic pass: pill controls, rounded glass cards, rounded-full pills.
 * Primary actions render as white pills; amber stays the accent color.
 * Control sizes are sm (px-3 py-1.5 text-xs) and md (px-4 py-2.5 text-sm).
 */

export const semanticColors = {
  primary: {
    border: "border-amber-300/25",
    background: "bg-amber-300/10",
    text: "text-amber-100",
    hover: "hover:bg-amber-300/15",
  },
  positive: {
    border: "border-emerald-300/25",
    background: "bg-emerald-300/10",
    text: "text-emerald-100",
    hover: "hover:bg-emerald-300/15",
  },
  negative: {
    border: "border-rose-300/25",
    background: "bg-rose-300/10",
    text: "text-rose-100",
    hover: "hover:bg-rose-300/15",
  },
  info: {
    border: "border-sky-300/25",
    background: "bg-sky-300/10",
    text: "text-sky-100",
    hover: "hover:bg-sky-300/15",
  },
  accentSecondary: {
    border: "border-violet-300/25",
    background: "bg-violet-300/10",
    text: "text-violet-100",
    hover: "hover:bg-violet-300/15",
  },
} as const;

export const radiusScale = {
  control: "rounded-full",
  card: "rounded-2xl",
  pill: "rounded-full",
  circularIcon: "rounded-full",
} as const;

export const controlSizes = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2.5 text-sm",
} as const;

export type SemanticColor = keyof typeof semanticColors;
export type ControlSize = keyof typeof controlSizes;
