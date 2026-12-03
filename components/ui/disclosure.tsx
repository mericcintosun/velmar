import * as React from "react";
import { cn } from "@/lib/utils";

// A one-line summary that folds heavier prose. Native details/summary, styled for clayblock.
function Disclosure({
  summary,
  className,
  children,
}: {
  summary: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <details className={cn("group rounded-md border border-line", className)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
        <span>{summary}</span>
        <span aria-hidden className="text-primary transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="max-w-[68ch] space-y-3 px-4 pb-4 text-sm leading-relaxed">{children}</div>
    </details>
  );
}

export { Disclosure };
