"use client";

import { useState } from "react";

export default function BindEmailBanner() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [message, setMessage] = useState("");

  async function save() {
    setState("saving");
    setMessage("");
    try {
      const response = await fetch("/api/account/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "Could not save email");
      setState("saved");
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  if (state === "saved") {
    return <p className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-5 py-3 text-sm text-neutral-300">Email bound to your account.</p>;
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 backdrop-blur-sm">
      <p className="text-sm text-neutral-300">Secure your account — bind an email address.</p>
      <input
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="you@example.com"
        className="min-w-52 flex-1 rounded-full border border-white/15 bg-black/60 px-4 py-2 text-sm text-white outline-none transition placeholder:text-neutral-600 focus:border-white/40 sm:max-w-64"
      />
      <button
        type="button"
        onClick={() => void save()}
        disabled={state === "saving" || !email.includes("@")}
        className="rounded-full bg-white px-5 py-2 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-50"
      >
        {state === "saving" ? "Saving…" : "Bind email"}
      </button>
      {state === "error" && <p role="alert" className="w-full text-xs text-rose-300">{message}</p>}
    </div>
  );
}
