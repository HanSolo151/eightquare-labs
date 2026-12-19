"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import { signIn } from "next-auth/react";

export default function UsernameForm({
  onSubmit,
}: {
  onSubmit: (username: string, chessUsername: string, providers: "lichess" | "chesscom" | "both") => void;
}) {
  const [value, setValue] = useState("");
  const [chessValue, setChessValue] = useState("");
  const [provider, setProvider] = useState<"lichess" | "chesscom" | "both">("lichess");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    const chessTrimmed = chessValue.trim();
    if ((provider === "lichess" || provider === "both") && !trimmed) return;
    if ((provider === "chesscom" || provider === "both") && !chessTrimmed) return;
    onSubmit(trimmed, chessTrimmed, provider);
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <div className="flex gap-2" role="group" aria-label="Chess platform">
        <Button type="button" variant={provider === "lichess" ? "primary" : "ghost"} onClick={() => setProvider("lichess")}>Lichess</Button>
        <Button type="button" variant={provider === "chesscom" ? "primary" : "ghost"} onClick={() => setProvider("chesscom")}>Chess.com</Button>
        <Button type="button" variant={provider === "both" ? "primary" : "ghost"} onClick={() => setProvider("both")}>Both</Button>
      </div>
      <Button type="button" variant="ghost" onClick={() => signIn("lichess", { callbackUrl: "/" })}>Connect Lichess account</Button>
      {(provider === "lichess" || provider === "both") && <><label htmlFor="lichess-username">Lichess username</label>
      <input
        id="lichess-username"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="e.g. brino"
        autoFocus
      /></>}
      {(provider === "chesscom" || provider === "both") && <><label htmlFor="chesscom-username">Chess.com username</label><input id="chesscom-username" value={chessValue} onChange={(e) => setChessValue(e.target.value)} placeholder="e.g. Hikaru" /></>}
      <Button type="submit" variant="primary" size="md" disabled={(provider === "lichess" && !value.trim()) || (provider === "chesscom" && !chessValue.trim()) || (provider === "both" && (!value.trim() || !chessValue.trim()))}>
        Load games
      </Button>
    </form>
  );
}
