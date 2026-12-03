import * as React from "react";
import { cn } from "@/lib/utils";

// A native checkbox in the clayblock tokens. Same attributes as <input type="checkbox">.
function Checkbox({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <input
      type="checkbox"
      className={cn(
        "mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded-md accent-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-deep disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export { Checkbox };
