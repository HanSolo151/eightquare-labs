"use client";

import type { ReactNode } from "react";
import OperaGame from "@/components/board3d/OperaGame";
import ThemeToggle from "@/components/ui/ThemeToggle";
import Wordmark from "@/components/ui/Wordmark";

export default function EntryScreen({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex min-h-dvh w-full max-w-[77.5rem] flex-col pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-10">
    <header className="-mr-3 flex items-center justify-between pt-3 lg:pt-6"><Wordmark /><ThemeToggle /></header>
    <main className="grid flex-1 items-center gap-x-12 gap-y-10 pb-10 pt-6 wide:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div>
        <h1 className="title max-w-lg !text-[clamp(2.1rem,1.5rem+2.6vw,3.5rem)]">Every lost game has a move you would take back.</h1>
        <p className="mt-4 max-w-md text-base text-ink-2">EightSquare finds yours, shows what it cost, and lets you play the position again.</p>
        {children}
      </div>
      <OperaGame />
    </main>
  </div>;
}
