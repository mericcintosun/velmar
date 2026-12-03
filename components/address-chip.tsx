"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { explorerUrl } from "@/lib/config";
import { cn } from "@/lib/utils";

const short = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}...${a.slice(-4)}` : a);

/**
 * A long Solana address in a small space: truncated text with the full value in `title`, a copy
 * button, and a devnet explorer link. Every control is at least 44px tall. `tone` matches the
 * surface it sits on: "block" on terracotta, "card" on a cream card.
 */
export function AddressChip({ address, label, tone = "block", className }: { address: string; label?: string; tone?: "block" | "card"; className?: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setFailed(false);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setFailed(true);
    }
  }

  const border = tone === "card" ? "border-deep" : "border-line";
  const hover = tone === "card" ? "hover:bg-primary" : "hover:bg-deep";
  return (
    <span className={cn("inline-flex min-w-0 max-w-full flex-wrap items-center gap-1 align-middle", className)}>
      {label && <span className="mr-1">{label}</span>}
      <code className={cn("inline-flex min-h-11 items-center rounded-md border px-2 font-sans text-sm", border)} title={address}>
        {short(address)}
      </code>
      <Button
        type="button"
        size="sm"
        variant={tone === "card" ? "onCard" : "outline"}
        onClick={() => void copy()}
        className="min-w-11 px-2"
        aria-label={`Copy the full address ${address}`}
      >
        {copied ? "Copied" : failed ? "Copy failed" : "Copy"}
      </Button>
      <a
        href={explorerUrl("address", address)}
        target="_blank"
        rel="noopener noreferrer"
        className={cn("inline-flex min-h-11 items-center rounded-md px-2 text-xs font-semibold underline underline-offset-4", hover)}
      >
        Explorer
      </a>
    </span>
  );
}
