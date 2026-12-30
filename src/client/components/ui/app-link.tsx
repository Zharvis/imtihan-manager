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
        brand: "font-semibold text-(--ui-foreground) no-underline",
        nav: "py-1 font-normal text-(--ui-muted-foreground) no-underline hover:text-(--ui-foreground) aria-[current=page]:font-medium aria-[current=page]:text-(--ui-foreground)",
      },
    },
    defaultVariants: { variant: "text" },
  },
);

interface LinkAnchorProps extends ComponentProps<"a"> {
  variant?: "text" | "brand" | "nav";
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
