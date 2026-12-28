import type { ComponentProps } from "react";
import { cn } from "./cn.ts";
import { cardClass } from "./styles.ts";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn(cardClass, className)} {...props} />;
}
