"use client";

import Link from "next/link";
import { ErrorState } from "@/components/states";

// Prints no error details: the message may carry internals.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-24">
      <h1 className="text-4xl font-semibold md:text-5xl">Velmar hit a snag on this page</h1>
      <ErrorState message="Something on this page failed to load. Try again, or go back to the start." onRetry={() => reset()}>
        <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">
          Back to Velmar
        </Link>
      </ErrorState>
    </div>
  );
}
