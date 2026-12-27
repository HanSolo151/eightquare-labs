"use client";

import { Suspense, useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { BrandMark } from "@/components/Brand";

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-black font-mono text-sm text-neutral-500">Loading…</main>}>
      <VerifyEmailContent />
    </Suspense>
  );
}

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");
  const [error, setError] = useState<string | null>(null);

  const missingToken = !token;

  useEffect(() => {
    if (missingToken) return;
    let active = true;
    void signIn("email", { token, redirect: false }).then((result) => {
      if (!active) return;
      if (result?.ok) {
        router.replace("/dashboard/home");
      } else {
        setError("This sign-in link is invalid or has expired. Request a new one.");
      }
    }).catch(() => {
      if (active) setError("Sign-in failed. Please try again.");
    });
    return () => { active = false; };
  }, [missingToken, router, token]);

  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-[#0b0b0d] px-6 font-sans text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-math-grid opacity-80" />
      <BrandMark className="h-10 w-[197px]" />
      {missingToken || error ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <p className="max-w-sm text-sm text-rose-300">{missingToken ? "This sign-in link is missing its token." : error}</p>
          <Link href="/login" className="rounded-full bg-white px-7 py-2.5 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200">
            Back to sign in
          </Link>
        </div>
      ) : (
        <p className="font-mono text-sm text-neutral-500">Signing you in…</p>
      )}
    </main>
  );
}
