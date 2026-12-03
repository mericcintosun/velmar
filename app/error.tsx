"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

// Prints no error details: the message may carry internals.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-24">
      <h1 className="text-4xl font-semibold md:text-5xl">Velmar hit a snag on this page</h1>
      <p className="max-w-[68ch] text-lg leading-relaxed">Try again, or go back to the start.</p>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => reset()}>Try again</Button>
        <Button asChild variant="outline">
          <Link href="/">Back to Velmar</Link>
        </Button>
      </div>
    </div>
  );
}
