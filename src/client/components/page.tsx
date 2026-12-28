import type { ComponentProps, ReactNode } from "react";
import { ErrorMessage } from "./error-message.tsx";
import { cn } from "./ui/cn.ts";

export function PageHeader({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="grow text-2xl font-semibold tracking-tight wrap-anywhere">{title}</h1>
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

export function Muted({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn(muted, className)} {...props} />;
}

export function SectionTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("text-lg font-semibold", className)} {...props} />;
}
