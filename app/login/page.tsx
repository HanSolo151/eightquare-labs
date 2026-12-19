"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Pill from "@/components/ui/Pill";

export default function LoginPage() {
  const [accountId, setAccountId] = useState("");
  const [error, setError] = useState("");

  function enterWithAccountId(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = accountId.trim();
    if (!id) {
      setError("Enter your Eightsquare account ID to continue.");
      return;
    }
    if (process.env.NEXT_PUBLIC_EIGHTSQUARE_ACCOUNT_LOGIN === "true") {
      window.localStorage.setItem("eightsquare:account-id", id);
      window.location.assign("/dashboard/home");
      return;
    }
    setError("Account ID sign-in is not configured for this environment yet.");
  }

  function continueWithGoogle() {
    if (process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true") {
      void signIn("google", { callbackUrl: "/dashboard/home" });
      return;
    }
    setError("Google sign-in needs Google OAuth credentials in the environment.");
  }

  return (
    <main className="min-h-screen bg-math-grid font-mono text-white">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 py-6 sm:px-8 sm:py-8">
        <header className="flex items-center justify-between border-b border-white/10 pb-4">
          <span className="text-sm font-semibold tracking-[0.18em] text-neutral-100">EIGHTSQUARE</span>
          <Pill variant="neutral">Private analysis workspace</Pill>
        </header>

        <section className="grid flex-1 items-center gap-10 py-14 lg:grid-cols-[1fr_440px] lg:py-20">
          <div className="max-w-2xl">
            <p className="text-[10px] uppercase tracking-[0.28em] text-emerald-300/80">Chess review / 01</p>
            <h1 className="mt-5 text-4xl leading-tight text-neutral-100 sm:text-6xl">One position<br />to face.</h1>
            <p className="mt-6 max-w-xl text-sm leading-7 text-neutral-400">Turn your games into a clear practice loop. Eightsquare finds the moments worth revisiting, then gives you a concrete next position to solve.</p>
            <div className="mt-8 grid max-w-lg gap-3 text-xs text-neutral-500 sm:grid-cols-3">
              <span className="border-l border-amber-300/60 pl-3">Saved game archive</span>
              <span className="border-l border-emerald-300/60 pl-3">Move-level signals</span>
              <span className="border-l border-sky-300/60 pl-3">Focused practice</span>
            </div>
          </div>

          <Card className="border-l-2 border-l-amber-300/70 p-6 sm:p-8">
            <p className="text-[10px] uppercase tracking-[0.24em] text-amber-200/80">Enter the workspace</p>
            <h2 className="mt-3 text-2xl text-neutral-100">Enter your workspace</h2>
            <p className="mt-3 text-sm leading-6 text-neutral-500">Use your Eightsquare account ID to continue. Lichess and Chess.com are connected later as game sources, not as your Eightsquare identity.</p>
            <form onSubmit={enterWithAccountId} className="mt-6 space-y-3">
              <label htmlFor="account-id" className="block text-[10px] uppercase tracking-[0.18em] text-neutral-500">Account ID</label>
              <input id="account-id" value={accountId} onChange={(event) => { setAccountId(event.target.value); setError(""); }} placeholder="e.g. neerad151" autoComplete="username" className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-3 text-sm text-white outline-none placeholder:text-neutral-700 focus:border-amber-200/60" />
              <Button type="submit" variant="primary" size="md" className="w-full">Continue with Account ID →</Button>
            </form>
            <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.18em] text-neutral-700"><span className="h-px flex-1 bg-white/10" />or<span className="h-px flex-1 bg-white/10" /></div>
            <Button type="button" variant="secondary" size="md" className="w-full" onClick={continueWithGoogle}>Continue with Google</Button>
            {error && <p role="alert" className="mt-4 text-xs leading-5 text-rose-200">{error}</p>}
            <p className="mt-4 text-center text-[11px] leading-5 text-neutral-600">Game connections happen inside the dashboard.</p>
          </Card>
        </section>
      </div>
    </main>
  );
}
