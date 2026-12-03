import * as React from "react";
import { cn } from "@/lib/utils";

// A one-line summary that folds heavier prose. Native details/summary, styled for clayblock.
// tone "block" sits on a terracotta block, "card" inside a cream card.
function Disclosure({
  summary,
  tone = "block",
  className,
  children,
}: {
  summary: string;
  tone?: "block" | "card";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <details className={cn("group rounded-md border", tone === "card" ? "border-deep" : "border-line", className)}>
      <summary
        className={cn(
          "flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-md px-4 py-2 font-semibold focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden",
          tone === "card" ? "focus-visible:ring-deep" : "focus-visible:ring-ring"
        )}
      >
        <span>{summary}</span>
        <span aria-hidden className={cn("transition-transform group-open:rotate-45", tone === "card" ? "text-deep" : "text-primary")}>
          +
        </span>
      </summary>
      <div className="max-w-[68ch] space-y-3 px-4 pb-4 text-sm leading-relaxed">{children}</div>
    </details>
  );
}

export { Disclosure };
