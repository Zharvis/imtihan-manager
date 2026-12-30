import type { ReactNode } from "react";
import { cn } from "./cn.ts";

export function List({
  label,
  flush,
  children,
}: {
  label: string;
  /** Under something that already ends in a line. */
  flush?: boolean;
  children: ReactNode;
}) {
  return (
    <ul
      aria-label={label}
      className={cn(
        "divide-y divide-(--ui-border) border-b border-(--ui-border)",
        !flush && "border-t",
      )}
    >
      {children}
    </ul>
  );
}

export function ListRow({ children }: { children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      {children}
    </li>
  );
}
