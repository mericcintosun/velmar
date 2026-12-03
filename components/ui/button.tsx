import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Clayblock buttons: flat fills, soft 0.375rem corners, no shadows, no gradients.
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-ink",
        secondary: "bg-ink text-on-accent hover:bg-primary",
        outline: "border border-line bg-transparent text-foreground hover:bg-deep",
        onCard: "border border-deep bg-transparent text-on-accent hover:bg-primary",
        ink: "bg-on-accent text-primary hover:bg-deep hover:text-ink",
        ghost: "text-foreground hover:bg-deep",
        destructive: "bg-bad text-on-accent hover:bg-ink",
        link: "text-primary underline underline-offset-4 hover:text-ink",
      },
      // Every size is at least 44px tall (touch target on the demo path).
      size: {
        default: "h-11 px-4",
        sm: "min-h-11 px-3 text-xs",
        lg: "h-12 px-7 text-base",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
