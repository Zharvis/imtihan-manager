import type { ComponentProps } from "react";
import { cn } from "./cn.ts";
import { cardClass, surfaceClass } from "./styles.ts";

interface CardProps extends ComponentProps<"section"> {
  /**
   * Medium is only for the one card of a page without a menu, like signing in.
   * Large is only for the main page's next student. Flush has no padding, for a
   * band and rows that reach the edges.
   */
  size?: "default" | "medium" | "large" | "flush";
}

export function Card({ size = "default", className, ...props }: CardProps) {
  return (
    <section
      className={cn(
        size === "flush" ? surfaceClass : cardClass,
        size === "medium" && "p-6",
        size === "large" && "p-5 sm:p-6 lg:p-8",
        className,
      )}
      {...props}
    />
  );
}

/** The gray top of a flush card, with its title and what belongs to all of it. */
export function CardBand({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-12 items-center gap-3 rounded-t-[calc(var(--ui-radius)*1.5-1px)] border-b border-(--ui-border) bg-(--app-band) px-4 py-2",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      className={cn(
        "text-sm font-semibold wrap-anywhere",
        className,
      )}
      {...props}
    />
  );
}
