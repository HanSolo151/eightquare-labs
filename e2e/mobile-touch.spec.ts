import { expect, test, type Page } from "@playwright/test";

const target = process.env.E2E_SPAR_URL;
const fromSquare = process.env.E2E_TOUCH_FROM_SQUARE;
const toSquare = process.env.E2E_TOUCH_TO_SQUARE;
test.skip(!process.env.E2E_STORAGE_STATE || !target || !fromSquare || !toSquare, "Set E2E_STORAGE_STATE, E2E_SPAR_URL, and legal E2E_TOUCH_FROM_SQUARE/E2E_TOUCH_TO_SQUARE coordinates.");

async function openBoard(page: Page) {
  await page.goto(target!);
  await page.getByRole("button", { name: /start this spar/i }).click();
  const board = page.locator('[data-chessground-board="true"][data-interactive="true"]').last();
  await expect(board).toBeVisible();
  return board;
}

async function squarePoint(page: Page, board: ReturnType<Page["locator"]>, square: string) {
  const rect = await board.boundingBox();
  if (!rect) throw new Error("Interactive Chessground board has no layout box.");
  const orientation = await board.getAttribute("data-orientation");
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const col = orientation === "black" ? 7 - file : file;
  const row = orientation === "black" ? rank : 7 - rank;
  return { x: rect.x + (col + 0.5) * rect.width / 8, y: rect.y + (row + 0.5) * rect.height / 8 };
}

test("mobile tap selects and moves a piece", async ({ page }) => {
  const board = await openBoard(page);
  const before = await board.getAttribute("data-fen");
  const from = await squarePoint(page, board, fromSquare!);
  const to = await squarePoint(page, board, toSquare!);
  await page.touchscreen.tap(from.x, from.y);
  await page.touchscreen.tap(to.x, to.y);
  await expect.poll(() => board.getAttribute("data-fen")).not.toBe(before);
});

test("mobile-sized drag moves a piece", async ({ page }) => {
  const board = await openBoard(page);
  const before = await board.getAttribute("data-fen");
  const from = await squarePoint(page, board, fromSquare!);
  const to = await squarePoint(page, board, toSquare!);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => board.getAttribute("data-fen")).not.toBe(before);
});
