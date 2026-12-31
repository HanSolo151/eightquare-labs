import { ViewTransition, type ReactNode } from "react";

/**
 * Marks the page's main board. Going from one page to another that also has
 * one, the board travels to its new place instead of being cut. Use once a page.
 */
export default function BoardTransition({ children }: { children: ReactNode }) {
  return <ViewTransition name="main-board" share="board-move" default="none">{children}</ViewTransition>;
}
