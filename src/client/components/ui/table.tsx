import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn.ts";

const numericClass = "text-right whitespace-nowrap tabular-nums";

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
    <div className="overflow-x-auto">
      <table aria-label={label} className="w-full border-collapse text-left">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.label}
                scope="col"
                className={cn(
                  "py-2 pr-4 font-medium text-(--ui-muted-foreground) last:pr-0",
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
}

export function TableCell({ numeric, className, ...props }: TableCellProps) {
  return (
    <td
      className={cn(
        "border-t border-(--ui-border) py-2 pr-4 align-top last:pr-0",
        numeric && numericClass,
        className,
      )}
      {...props}
    />
  );
}
