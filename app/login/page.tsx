"use client";

import { signIn, useSession } from "next-auth/react";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/Brand";

export default function LoginPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true";

  useEffect(() => {
    if (session?.user) router.replace("/dashboard/home");
  }, [session, router]);

  if (status === "loading") {
    return <main className="flex min-h-screen items-center justify-center bg-black font-mono text-sm text-neutral-500">Loading…</main>;
  }

  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-[#0b0b0d] px-6 font-sans text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-math-grid opacity-80" />
      <div className="flex flex-col items-center text-center">
        <BrandMark className="mb-4 h-10 w-[197px]" />
        <p className="mt-3 max-w-sm text-sm leading-6 text-neutral-500">Sign in to save your games, revisit interesting positions, and keep your progress close.</p>
      </div>
      {googleEnabled && (
        <button
          onClick={() => signIn("google", { callbackUrl: "/dashboard/home" })}
          className="rounded-full bg-white px-7 py-2.5 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200"
        >
          Continue with Google
        </button>
      )}
      <button
        onClick={() => signIn("lichess", { callbackUrl: "/dashboard/home" })}
        className="rounded-full border border-white/20 px-7 py-2.5 text-sm text-neutral-300 transition hover:border-white/50 hover:text-white"
      >
        {googleEnabled ? "Link or sign in with Lichess" : "Sign in with Lichess"}
      </button>
      <p className="max-w-sm text-center text-xs leading-5 text-neutral-600">
        Chess.com accounts are linked from the dashboard after sign-in via a profile verification code.
      </p>
    </main>
  );
}
