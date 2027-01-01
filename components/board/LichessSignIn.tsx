"use client";

import { signIn } from "next-auth/react";
import Button from "@/components/ui/Button";

export default function LichessSignIn() {
  return <div className="mt-8 flex flex-wrap gap-2">
    <Button variant="primary" size="md" onClick={() => void signIn("lichess", { callbackUrl: "/dashboard/home" })}>Sign in with Lichess</Button>
    <Button href="/" size="md">Try it with a username</Button>
  </div>;
}
