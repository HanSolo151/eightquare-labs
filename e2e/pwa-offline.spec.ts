import { expect, test } from "@playwright/test";

const target = process.env.E2E_OFFLINE_SPAR_URL;
test.skip(!process.env.E2E_STORAGE_STATE || !target, "Set E2E_STORAGE_STATE and E2E_OFFLINE_SPAR_URL to a controlled flagged position.");

test("authenticated shell and cached spar position render after going offline", async ({ page, context }) => {
  await page.goto(target!);
  await page.getByRole("button", { name: /start this spar/i }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    for (let attempt = 0; attempt < 40; attempt++) {
      const cache = await caches.open("eightsquare-spar-private-v1");
      if (await cache.match(`${location.origin}/__offline_spar__/latest`)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("Spar position was not cached before the offline reload.");
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Offline Practice" })).toBeVisible();
  await expect(page.locator("#board")).toBeVisible();
  await expect(page.getByRole("status")).toContainText(/Move \d+ vs/);
});
