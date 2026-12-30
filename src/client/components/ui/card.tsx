import type { ComponentProps } from "react";
import { cn } from "./cn.ts";
import { cardClass } from "./styles.ts";

interface CardProps extends ComponentProps<"section"> {
  /** Large is only for the main page's next student. */
  size?: "default" | "large";
}

export function Card({ size = "default", className, ...props }: CardProps) {
  return (
    <section
      className={cn(
        cardClass,
        size === "large" && "p-5 sm:p-6 lg:p-8",
        className,
      )}
      {...props}
    />
  );
}
