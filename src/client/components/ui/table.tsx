import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn.ts";
import { surfaceClass } from "./styles.ts";

const numericClass = "text-end whitespace-nowrap tabular-nums";

export function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: { label: string; numeric?: boolean }[];
  children: ReactNode;
}) {
  return (
    // Relative, so that text only for screen readers can't widen the page.
    <div className={cn(surfaceClass, "relative overflow-x-auto")}>
      <table aria-label={label} className="w-full border-collapse text-start">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className={cn(
                  "bg-(--app-band) px-4 py-2.5 text-start font-medium text-(--ui-muted-foreground)",
                  column.numeric && numericClass,
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

interface TableCellProps extends ComponentProps<"td"> {
  numeric?: boolean;
  /** Holds RowActions, at the end. Their buttons are higher than a line of text. */
  actions?: boolean;
}

export function TableCell({
  numeric,
  actions,
  className,
  children,
  ...props
}: TableCellProps) {
  return (
    <td
      className={cn(
        "border-t border-(--ui-border) px-4 py-2.5 align-top",
        numeric && numericClass,
        actions && "py-0.5",
        className,
      )}
      {...props}
    >
      {actions ? <div className="flex justify-end">{children}</div> : children}
    </td>
  );
}
