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
    return <p className="rounded-2xl border border-gold/20 bg-gold/[0.06] px-5 py-3 text-sm text-ink/70">Email bound to your account.</p>;
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-5 py-4 backdrop-blur-sm">
      <p className="text-sm text-ink/70">Secure your account — bind an email address.</p>
      <input
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="you@example.com"
        className="min-w-52 flex-1 rounded-full border border-line-strong bg-paper/60 px-4 py-2 text-sm text-ink outline-none transition placeholder:text-mute focus:border-line-strong sm:max-w-64"
      />
      <button
        type="button"
        onClick={() => void save()}
        disabled={state === "saving" || !email.includes("@")}
        className="rounded-full bg-ink px-5 py-2 text-sm font-medium text-paper transition hover:opacity-90 disabled:opacity-50"
      >
        {state === "saving" ? "Saving…" : "Bind email"}
      </button>
      {state === "error" && <p role="alert" className="w-full text-xs text-neg">{message}</p>}
    </div>
  );
}
