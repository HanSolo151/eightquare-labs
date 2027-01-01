"use client";

import { useState } from "react";
import ConnectAccountsModal, { type ChessAccountSummary } from "@/components/ConnectAccountsModal";
import SourceFilterToggle from "@/components/SourceFilterToggle";

/**
 * Dashboard header controls: source filter + account binding modal.
 * The modal auto-opens once when the user has no bound chess accounts.
 */
export default function DashboardControls({
  accounts,
}: {
  accounts: ChessAccountSummary[];
}) {
  const [modalOpen, setModalOpen] = useState(accounts.length === 0);
  const boundProviders = {
    lichess: accounts.some((a) => a.provider === "lichess" && a.isVerified),
    chesscom: accounts.some((a) => a.provider === "chesscom" && a.isVerified),
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SourceFilterToggle boundProviders={boundProviders} />
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="press rounded-lg border border-line-strong/60 bg-sheet px-3 py-1.5 text-xs font-medium text-ink-2 transition hover:border-line-strong hover:bg-panel hover:text-ink"
      >
        Accounts
      </button>
      <ConnectAccountsModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        accounts={accounts}
        autoOpened={accounts.length === 0}
      />
    </div>
  );
}
