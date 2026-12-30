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
    border: "border-gold/25",
    background: "bg-gold/10",
    text: "text-gold-ink",
    hover: "hover:bg-gold/15",
  },
  positive: {
    border: "border-pos/25",
    background: "bg-pos/10",
    text: "text-pos",
    hover: "hover:bg-pos/15",
  },
  negative: {
    border: "border-neg/25",
    background: "bg-neg/10",
    text: "text-neg",
    hover: "hover:bg-neg/15",
  },
  info: {
    border: "border-info/25",
    background: "bg-info/10",
    text: "text-info",
    hover: "hover:bg-info/15",
  },
  accentSecondary: {
    border: "border-accent2/25",
    background: "bg-accent2/10",
    text: "text-accent2",
    hover: "hover:bg-accent2/15",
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
