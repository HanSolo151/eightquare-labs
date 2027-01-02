import { expect, test } from "@playwright/test";

const target = process.env.E2E_MOMENT_SHARE_URL;
test.skip(!process.env.E2E_STORAGE_STATE || !target, "Set E2E_STORAGE_STATE and E2E_MOMENT_SHARE_URL to an owned Ghost Replay share surface.");

test("mobile WebKit triggers a PNG download", async ({ page }) => {
  await page.goto(target!);
  const download = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByRole("button", { name: /download png/i }).click();
  const artifact = await download;
  expect(artifact.suggestedFilename()).toMatch(/\.png$/i);
});
