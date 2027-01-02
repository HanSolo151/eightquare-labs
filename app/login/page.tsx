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

  function afterSignIn(): string {
    if (typeof window === "undefined") return "/dashboard/home";
    return new URLSearchParams(window.location.search).get("claim") === "diagnosis"
      ? "/claim/diagnosis"
      : "/dashboard/home";
  }

  useEffect(() => {
    if (session?.user) {
      const destination = new URLSearchParams(window.location.search).get("claim") === "diagnosis"
        ? "/claim/diagnosis"
        : "/dashboard/home";
      router.replace(destination);
    }
  }, [session, router]);

  async function sendMagicLink() {
    setEmailState("sending");
    setEmailMessage(null);
    setDevLink(null);
    try {
      const res = await fetch("/api/auth/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), callbackUrl: afterSignIn() }),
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
    return <main className="flex min-h-screen items-center justify-center bg-paper font-mono text-sm text-mute">Loading…</main>;
  }

  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-paper px-6 font-sans text-ink">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-math-grid opacity-80" />
      <div className="flex flex-col items-center text-center">
        <BrandMark className="mb-4 h-10 w-[197px]" />
        <p className="mt-3 max-w-sm text-sm leading-6 text-mute">Sign in to save your games, revisit interesting positions, and keep your progress close.</p>
      </div>
      {googleEnabled && (
        <button
          onClick={() => signIn("google", { callbackUrl: afterSignIn() })}
          className="rounded-full bg-ink px-7 py-2.5 text-sm font-medium text-paper transition hover:opacity-90"
        >
          Continue with Google
        </button>
      )}
      {emailState === "sent" ? (
        <div className="flex max-w-sm flex-col items-center gap-2 text-center">
          <p className="text-sm text-pos">Check your email — we sent a sign-in link to {email.trim()}.</p>
          {devLink && (
            <a href={devLink} className="font-mono text-xs text-gold-ink underline break-all">
              Dev mode: open link directly
            </a>
          )}
          <button onClick={() => { setEmailState("idle"); setEmail(""); }} className="mt-1 text-xs text-mute hover:text-ink/70">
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
            className="w-full rounded-full border border-line-strong bg-card px-5 py-2.5 text-sm text-ink outline-none transition placeholder:text-mute focus:border-line-strong"
          />
          <button
            type="submit"
            disabled={emailState === "sending" || !email.trim()}
            className="shrink-0 rounded-full border border-line-strong px-5 py-2.5 text-sm text-ink transition hover:border-line-strong hover:text-ink disabled:opacity-40"
          >
            {emailState === "sending" ? "Sending…" : "Email me a link"}
          </button>
        </form>
      )}
      {emailState === "error" && <p className="text-xs text-neg">{emailMessage}</p>}
      <button
        onClick={() => signIn("lichess", { callbackUrl: "/dashboard/home" })}
        className="rounded-full border border-line-strong px-7 py-2.5 text-sm text-ink/70 transition hover:border-line-strong hover:text-ink"
      >
        {googleEnabled ? "Link or sign in with Lichess" : "Sign in with Lichess"}
      </button>
      <p className="max-w-sm text-center text-xs leading-5 text-mute">
        Chess.com accounts are linked from the dashboard after sign-in via a profile verification code.
      </p>
    </main>
  );
}
