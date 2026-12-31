import type { ReactNode } from "react";
import { Muted } from "./page.tsx";
import { cn } from "./ui/cn.ts";

/** A question's number in its section, or a set's, like "2–4". */
export function SlotNumber({
  first,
  length = 1,
}: {
  first: number;
  length?: number;
}) {
  return (
    <span className="my-0.5 inline-flex h-7 min-w-7 items-center justify-center justify-self-start rounded-(--ui-radius) bg-(--ui-muted) px-1 text-xs font-semibold whitespace-nowrap text-(--ui-muted-foreground) tabular-nums">
      {length > 1 ? `${first}–${first + length - 1}` : first}
    </span>
  );
}

const columns =
  "grid grid-cols-[2.75rem_minmax(0,1fr)_2rem] items-start gap-x-3 gap-y-2 px-4 sm:grid-cols-[2.75rem_minmax(0,1fr)_5rem_6.5rem_2rem]";

/** A question of a created exam, with its number in the same column. */
export function CreatedSlot({
  number,
  label,
  facts,
  children,
}: {
  number: ReactNode;
  label: string;
  /** Its points, and how it's drawn. */
  facts: string;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 px-4 py-3">
      {number}
      <div className="flex flex-col gap-2 pt-1 wrap-anywhere">
        <p>
          <span className="sr-only">{label} </span>
          <Muted>{facts}</Muted>
        </p>
        {children}
      </div>
    </li>
  );
}

/** Names the columns below. On a phone each field shows its own label. */
export function SlotColumns() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        columns,
        "pt-3 text-xs font-medium text-(--ui-muted-foreground) max-sm:hidden",
      )}
    >
      <span className="col-start-2">Soru</span>
      <span>En düşük</span>
      <span>En yüksek</span>
    </div>
  );
}

/** One line of a section: number, question, points and menu, in the same columns. */
export function SlotRow({
  number,
  points,
  menu,
  group,
  children,
}: {
  number?: ReactNode;
  points?: ReactNode;
  menu?: ReactNode;
  /** Names the row as a group. */
  group?: string;
  children: ReactNode;
}) {
  return (
    <div role={group && "group"} aria-label={group} className={columns}>
      {number}
      <div
        className={cn(
          "col-start-2 flex min-h-8 min-w-0 flex-col justify-center",
          !menu && "max-sm:col-end-4",
        )}
      >
        {children}
      </div>
      {points && (
        <div className="flex gap-3 max-sm:col-start-2 max-sm:col-end-4 sm:contents">
          {points}
        </div>
      )}
      {menu && (
        <div className="col-start-3 row-start-1 sm:col-start-5">{menu}</div>
      )}
    </div>
  );
}
