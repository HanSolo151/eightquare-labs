/**
 * Dashboard token decisions (tournament-table system):
 * - primary / baize: primary actions, active navigation, and focus states.
 * - positive / baize: wins, improvements, and successful actions.
 * - negative / flag: losses, blunders, high severity, and warnings.
 * - info / steel: neutral information and Stockfish context.
 * - accentSecondary / plum: opponent-matched and Maia mimic badges only.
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
  control: "rounded-lg",
  card: "rounded-xl",
  pill: "rounded-full",
  circularIcon: "rounded-full",
} as const;

export const controlSizes = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2.5 text-sm",
} as const;

export type SemanticColor = keyof typeof semanticColors;
export type ControlSize = keyof typeof controlSizes;
