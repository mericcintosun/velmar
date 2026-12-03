"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [
  { href: "/forecast", label: "Rooms", match: (p: string) => p === "/forecast" || p.startsWith("/forecast/") },
  { href: "/how", label: "Method", match: (p: string) => p === "/how" },
];

const linkClass =
  "inline-flex min-h-11 items-center rounded-md px-3 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Header navigation: two links plus the one CTA. From md up they sit in one row; below md a
 * disclosure button opens a panel with the same three, which closes on navigation. The active
 * link carries aria-current and a visible underline.
 */
export function MainNav({ ctaHref }: { ctaHref: string }) {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  // Close the phone panel whenever the route changes.
  useEffect(() => setOpen(false), [pathname]);

  const items = (onPick?: () => void) =>
    links.map((l) => {
      const active = l.match(pathname);
      return (
        <Link
          key={l.href}
          href={l.href}
          onClick={onPick}
          aria-current={active ? "page" : undefined}
          className={cn(linkClass, active && "underline decoration-2")}
        >
          {l.label}
        </Link>
      );
    });

  return (
    <>
      <nav className="hidden items-center gap-2 text-sm md:flex" aria-label="Main">
        {items()}
        <Button asChild size="sm">
          <Link href={ctaHref}>Open the example room</Link>
        </Button>
      </nav>
      <button
        type="button"
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-line px-3 text-sm font-semibold hover:bg-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
        aria-expanded={open}
        aria-controls="main-nav-panel"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Close" : "Menu"}
      </button>
      <nav
        id="main-nav-panel"
        aria-label="Main"
        hidden={!open}
        className="w-full basis-full border-t border-line bg-background pb-3 pt-2 text-base md:hidden"
      >
        <div className="flex flex-col gap-1">
          {items(() => setOpen(false))}
          <Button asChild className="mt-2 w-full">
            <Link href={ctaHref} onClick={() => setOpen(false)}>
              Open the example room
            </Link>
          </Button>
        </div>
      </nav>
    </>
  );
}
