"use client";

import { signIn, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/Brand";

export default function LoginPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true";
  const [email, setEmail] = useState("");
  const [emailState, setEmailState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [emailMessage, setEmailMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  useEffect(() => {
    if (session?.user) router.replace("/dashboard/home");
  }, [session, router]);

  async function sendMagicLink() {
    setEmailState("sending");
    setEmailMessage(null);
    setDevLink(null);
    try {
      const res = await fetch("/api/auth/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; devLink?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not send sign-in link");
      setEmailState("sent");
      setDevLink(data.devLink ?? null);
    } catch (error) {
      setEmailState("error");
      setEmailMessage(error instanceof Error ? error.message : "Could not send sign-in link");
    }
  }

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
      {emailState === "sent" ? (
        <div className="flex max-w-sm flex-col items-center gap-2 text-center">
          <p className="text-sm text-emerald-300">Check your email — we sent a sign-in link to {email.trim()}.</p>
          {devLink && (
            <a href={devLink} className="font-mono text-xs text-amber-300 underline break-all">
              Dev mode: open link directly
            </a>
          )}
          <button onClick={() => { setEmailState("idle"); setEmail(""); }} className="mt-1 text-xs text-neutral-500 hover:text-neutral-300">
            Use a different email
          </button>
        </div>
      ) : (
        <form
          className="flex w-full max-w-xs items-center gap-2"
          onSubmit={(event) => { event.preventDefault(); void sendMagicLink(); }}
        >
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@email.com"
            className="w-full rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 text-sm text-white outline-none transition placeholder:text-neutral-600 focus:border-white/40"
          />
          <button
            type="submit"
            disabled={emailState === "sending" || !email.trim()}
            className="shrink-0 rounded-full border border-white/20 px-5 py-2.5 text-sm text-neutral-200 transition hover:border-white/50 hover:text-white disabled:opacity-40"
          >
            {emailState === "sending" ? "Sending…" : "Email me a link"}
          </button>
        </form>
      )}
      {emailState === "error" && <p className="text-xs text-rose-300">{emailMessage}</p>}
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
