// Skeleton, error and empty states shared by every route. Flat token blocks, no new keyframes.
// No kit imports and no hooks, so server loading files and client components can both use it.

import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One flat placeholder block in a token color. */
export function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("rounded-md bg-surface", className)} />;
}

/** Placeholder shaped like the content, with a status line for screen readers and slow eyes. */
export function Skeleton({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-6", className)}>
      <p role="status" className="text-sm">
        {label}
      </p>
      {children}
    </div>
  );
}

type Retry = { onRetry: () => void; retryHref?: never } | { retryHref: string; onRetry?: never };

/** A failure with a way forward. A retry (button or link) is required. */
export function ErrorState({
  title,
  message,
  retryLabel = "Try again",
  children,
  ...retry
}: { title?: string; message: string; retryLabel?: string; children?: ReactNode } & Retry) {
  return (
    <div className="max-w-[68ch] space-y-3 rounded-md bg-bad p-4 text-on-accent" role="alert">
      {title && <p className="font-semibold">{title}</p>}
      <p className="leading-relaxed">{message}</p>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {retry.onRetry ? (
          <Button size="sm" variant="onCard" onClick={retry.onRetry}>
            {retryLabel}
          </Button>
        ) : (
          <Button size="sm" variant="onCard" asChild>
            <Link href={retry.retryHref as string}>{retryLabel}</Link>
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}

type Cta = { ctaLabel: string; onCta: () => void; ctaHref?: never } | { ctaLabel: string; ctaHref: string; onCta?: never };

/**
 * Nothing to show yet, plus the one action that fixes it. The CTA is required.
 * tone "block" sits on a terracotta block, "card" inside a cream card.
 */
export function EmptyState({
  message,
  children,
  tone = "block",
  ...cta
}: { message: string; children?: ReactNode; tone?: "block" | "card" } & Cta) {
  const variant = tone === "card" ? "onCard" : "outline";
  return (
    <div className={cn("max-w-[68ch] space-y-3 rounded-md border p-4", tone === "card" ? "border-deep" : "border-line")}>
      <p className="leading-relaxed">{message}</p>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {cta.onCta ? (
          <Button size="sm" variant={variant} onClick={cta.onCta}>
            {cta.ctaLabel}
          </Button>
        ) : (
          <Button size="sm" variant={variant} asChild>
            <Link href={cta.ctaHref as string}>{cta.ctaLabel}</Link>
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}

// ---- Route skeletons ----

export function HomeSkeleton() {
  return (
    <Skeleton label="Loading Velmar..." className="mx-auto max-w-5xl px-5 py-20">
      <SkeletonBlock className="h-16 w-4/5 bg-surface" />
      <SkeletonBlock className="h-10 w-3/5 bg-surface" />
      <SkeletonBlock className="aspect-[3/2] w-full bg-deep" />
    </Skeleton>
  );
}

export function ForecastSkeleton() {
  return (
    <Skeleton label="Loading the workspace and the rooms already trading..." className="mx-auto max-w-5xl px-5 py-14">
      <SkeletonBlock className="h-12 w-2/3" />
      <SkeletonBlock className="h-6 w-1/2" />
      <SkeletonBlock className="h-36 w-full bg-deep" />
      <div className="grid gap-4 md:grid-cols-2">
        <SkeletonBlock className="h-32" />
        <SkeletonBlock className="h-32" />
      </div>
    </Skeleton>
  );
}

export function RoomSkeleton({ label = "Opening the room..." }: { label?: string }) {
  return (
    <Skeleton label={label}>
      <div className="flex flex-wrap gap-3">
        <SkeletonBlock className="h-6 w-40" />
        <SkeletonBlock className="h-6 w-28" />
        <SkeletonBlock className="h-6 w-36" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <SkeletonBlock className="h-80" />
        <div className="space-y-6">
          <SkeletonBlock className="h-44 bg-deep" />
          <SkeletonBlock className="h-28 bg-deep" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <SkeletonBlock className="h-32 bg-deep" />
        <SkeletonBlock className="h-32 bg-deep" />
        <SkeletonBlock className="h-32 bg-deep" />
      </div>
    </Skeleton>
  );
}

export function HowSkeleton() {
  return (
    <Skeleton label="Loading the method page..." className="mx-auto max-w-5xl px-5 py-14">
      <SkeletonBlock className="h-12 w-2/3" />
      <SkeletonBlock className="h-6 w-3/4" />
      <div className="grid gap-6 md:grid-cols-2">
        <SkeletonBlock className="h-56" />
        <SkeletonBlock className="h-56" />
        <SkeletonBlock className="h-56" />
        <SkeletonBlock className="h-56" />
      </div>
    </Skeleton>
  );
}
