import type { ReactNode } from "react";
import { cn } from "./ui/cn.ts";

/** Takes no input while the server works on what's inside. */
export const Lockable = ({
  isLocked,
  className,
  children,
}: {
  isLocked: boolean;
  className?: string;
  children: ReactNode;
}) => (
  <div inert={isLocked} className={cn("inert:opacity-60", className)}>
    {children}
  </div>
);
