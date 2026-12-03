"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [
  { href: "/forecast", label: "Rooms", match: (p: string) => p === "/forecast" || p.startsWith("/forecast/") },
  { href: "/how", label: "Method", match: (p: string) => p === "/how" },
];

/** Header navigation: two links plus the one CTA. The active link carries aria-current and a visible underline. */
export function MainNav({ ctaHref }: { ctaHref: string }) {
  const pathname = usePathname() ?? "/";
  return (
    <nav className="flex flex-wrap items-center gap-1 text-sm sm:gap-4" aria-label="Main">
      {links.map((l) => {
        const active = l.match(pathname);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-2 py-1 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active && "underline decoration-2"
            )}
          >
            {l.label}
          </Link>
        );
      })}
      <Button asChild size="sm">
        <Link href={ctaHref}>Open the example room</Link>
      </Button>
    </nav>
  );
}
