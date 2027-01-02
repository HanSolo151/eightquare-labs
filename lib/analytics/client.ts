"use client";

import type { AnalyticsEventProperties } from "@/lib/analytics/track";

/** Browser event path. The route validates the payload then calls server track(). */
export async function trackClient<K extends keyof AnalyticsEventProperties>(
  event: K,
  properties: AnalyticsEventProperties[K],
): Promise<boolean> {
  try {
    const response = await fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, properties }),
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
}
