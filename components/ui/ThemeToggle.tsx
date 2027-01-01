"use client";

import { useSyncExternalStore } from "react";

type Theme = "light" | "dark";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export default function ThemeToggle({ className }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(
    subscribe,
    () => document.documentElement.dataset.theme === "dark" ? "dark" : "light",
    () => "light",
  );
  const next: Theme = theme === "dark" ? "light" : "dark";

  return <button type="button" aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}
    onClick={() => {
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("eightsquare:theme", next); } catch { /* the choice still holds for this page */ }
    }}
    className={["press grid size-11 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-ink/5 hover:text-ink", className].filter(Boolean).join(" ")}>
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-[18px]">
      <circle cx="10" cy="10" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 2.75a7.25 7.25 0 0 1 0 14.5z" fill="currentColor" />
    </svg>
  </button>;
}
