import { createLink, type LinkComponent } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "./cn.ts";

const linkClass = cva(
  "inline h-auto rounded-xs border-0 bg-transparent p-0 text-start whitespace-normal underline-offset-4 outline-offset-2 transition-colors duration-150 ease-out hover:bg-transparent",
  {
    variants: {
      variant: {
        text: "[font:inherit] text-(--app-link) underline decoration-current/40 hover:decoration-current",
        row: "text-(--ui-foreground) no-underline hover:underline",
        table: "[font:inherit] text-(--ui-foreground) underline decoration-current/30 hover:decoration-current",
        brand: "text-base font-semibold text-(--ui-foreground) no-underline",
        nav: "inline-flex min-h-11 items-center rounded-none border-y-2 border-transparent font-medium whitespace-nowrap text-(--ui-muted-foreground) no-underline -outline-offset-2 hover:text-(--ui-foreground) aria-[current=page]:border-b-(--ui-primary) aria-[current=page]:font-semibold aria-[current=page]:text-(--app-link) lg:min-h-16",
      },
    },
    defaultVariants: { variant: "text" },
  },
);

interface LinkAnchorProps extends ComponentProps<"a"> {
  /**
   * Row is for the name that opens a list's row. Table is for links in cells.
   * Both are neutral, because they repeat.
   */
  variant?: "text" | "row" | "table" | "brand" | "nav";
}

function LinkAnchor({ variant, className, ...props }: LinkAnchorProps) {
  return (
    <Button
      className={cn(linkClass({ variant }), className)}
      render={<a {...props} />}
    />
  );
}

const RouterLink = createLink(LinkAnchor);

/** A router link that looks like text. Agents only see links made from a Button. */
export const AppLink: LinkComponent<typeof LinkAnchor> = (props) => (
  <RouterLink {...props} />
);
