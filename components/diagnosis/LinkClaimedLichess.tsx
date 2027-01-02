"use client";

import { signIn } from "next-auth/react";

export default function LinkClaimedLichess({ username }: { username: string }) {
  return (
    <button
      type="button"
      onClick={() => signIn("lichess", { callbackUrl: "/dashboard/home?bound=lichess" })}
      className="rounded-full bg-ink px-6 py-3 text-sm font-medium text-paper transition hover:opacity-90"
    >
      Connect @{username} on Lichess
    </button>
  );
}
