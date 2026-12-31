import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { surfaceClass } from "./styles.ts";

export function List({
  label,
  flush,
  surface,
  children,
}: {
  label: string;
  /** Under something that already ends in a line. */
  flush?: boolean;
  /** On a white panel of its own, straight on the page. */
  surface?: boolean;
  children: ReactNode;
}) {
  return (
    <ul
      aria-label={label}
      className={cn(
        "divide-y divide-(--ui-border)",
        surface
          ? [surfaceClass, "*:px-4"]
          : ["border-b border-(--ui-border)", !flush && "border-t"],
      )}
    >
      {children}
    </ul>
  );
}

/**
 * What can be done with a row, at its end. For quiet buttons, whose padding
 * doesn't show. Gives them the height of a row's action.
 */
export function RowActions({ children }: { children: ReactNode }) {
  return (
    <span className="-me-3 flex max-w-[calc(100%+1.5rem)] shrink-0 flex-wrap *:min-h-9 max-sm:-ms-3 pointer-coarse:*:min-h-11">
      {children}
    </span>
  );
}

export function ListRow({ children }: { children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      {children}
    </li>
  );
}
