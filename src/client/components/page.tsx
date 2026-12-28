import type { ReactNode } from "react";
import { ErrorMessage } from "./error-message.tsx";

export function PageHeader({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="grow text-2xl font-semibold wrap-anywhere">{title}</h1>
      {children}
    </div>
  );
}

/** A query's error, or its loading and empty text. Nothing once there are rows. */
export function ListStatus({
  query,
  empty,
}: {
  query: { error: Error | null; isPending: boolean; data?: unknown[] };
  empty: string;
}) {
  if (query.error) return <ErrorMessage error={query.error} />;
  if (query.isPending) return <p>Yükleniyor…</p>;
  if (query.data?.length === 0) return <p className={muted}>{empty}</p>;
  return null;
}

const muted = "text-(--ui-muted-foreground)";

export function Muted({ children }: { children: ReactNode }) {
  return <span className={muted}>{children}</span>;
}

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

export function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table
        aria-label={label}
        className="w-full border-collapse text-left [&_td]:border-t [&_td]:border-(--ui-border) [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:py-2 [&_th]:pr-4 [&_th]:font-medium"
      >
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
