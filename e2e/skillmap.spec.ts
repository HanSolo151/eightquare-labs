import { expect, test } from "@playwright/test";

test.skip(!process.env.E2E_STORAGE_STATE || process.env.E2E_SKILLMAP_READY !== "1", "Set E2E_STORAGE_STATE and E2E_SKILLMAP_READY=1 for a controlled account with five or more games.");

test("skill map adapts to viewport, scrubs, and opens a node destination", async ({ page }) => {
  await page.goto("/dashboard/progress");
  const isMobile = (page.viewportSize()?.width ?? 1280) < 768;
  if (isMobile) {
    await expect(page.getByRole("button", { name: "Show 3D map" })).toBeVisible();
    await expect(page.getByRole("img", { name: /radar chart/i })).toBeVisible();
  } else {
    await expect(page.getByRole("button", { name: "Show 2D grid" })).toBeVisible();
    await expect(page.locator("[data-node-count='6']")).toBeVisible();
    await page.getByRole("button", { name: "Show 2D grid" }).click();
    await expect(page.getByRole("img", { name: /radar chart/i })).toBeVisible();
  }
  const slider = page.getByRole("slider", { name: "Skill timeline position" });
  await expect(slider).toBeVisible();
  await expect(page.getByRole("link", { name: /Accuracy/ })).toBeVisible();
  await page.getByRole("link", { name: /Accuracy/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/skillmap\/accuracy$/);
  await expect(page.getByRole("heading", { name: "Accuracy practice" })).toBeVisible();
});
