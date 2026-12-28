import type { ReactNode } from "react";

export function List({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <ul
      aria-label={label}
      className="divide-y divide-(--ui-border) border-y border-(--ui-border)"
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
