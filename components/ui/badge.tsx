import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Solid fills only (clayblock has no tints). Semantic variants mark state, never brand.
const badgeVariants = cva("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold", {
  variants: {
    variant: {
      default: "bg-primary text-on-accent",
      outline: "border border-line text-foreground",
      onCard: "border border-deep text-on-accent",
      ok: "bg-ok text-on-accent",
      warn: "bg-warn text-on-accent",
      bad: "bg-bad text-on-accent",
      block: "bg-deep text-ink",
    },
  },
  defaultVariants: { variant: "default" },
});

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
