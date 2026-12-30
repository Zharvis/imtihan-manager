import type { ReactNode } from "react";
import { Muted } from "./page.tsx";
import { ListRow } from "./ui/list.tsx";

type Detail = string | false | null | undefined;

/** Short facts in one line, like a class and a number. Leaves out empty ones. */
export function Details({ items }: { items: Detail[] }) {
  return (
    <Muted>
      {items
        .filter((item) => item)
        .map((item, index) => (
          <span key={index}>
            {index > 0 && " · "}
            <bdi>{item}</bdi>
          </span>
        ))}
    </Muted>
  );
}

/** A student in a list, with what can be done as its children. */
export function StudentRow({
  name,
  details,
  children,
}: {
  name: string;
  details: Detail[];
  children: ReactNode;
}) {
  return (
    <ListRow>
      {/* On a phone, two buttons go under the name rather than squeeze it. */}
      <span className="flex min-w-0 flex-1 basis-40 flex-wrap items-baseline gap-x-4 wrap-anywhere">
        <bdi className="font-medium">{name}</bdi> <Details items={details} />
      </span>
      <span className="flex flex-wrap gap-2">{children}</span>
    </ListRow>
  );
}
