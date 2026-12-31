import type { Metadata } from "next";
import Button from "@/components/ui/Button";
import Wordmark from "@/components/ui/Wordmark";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return <main className="mx-auto flex min-h-dvh w-full max-w-[77.5rem] flex-col px-4 py-6 sm:px-6 lg:px-10">
    <Wordmark />
    <div className="my-auto py-16">
      <h1 className="title">That is not a legal move.</h1>
      <p className="mt-3 text-base text-ink-2">There is no page at this address.</p>
      <Button href="/" variant="primary" size="md" className="mt-6">Back to the start</Button>
    </div>
  </main>;
}
