import { createLink, type LinkComponent } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import type { ComponentProps } from "react";

function LinkAnchor({ className = "underline", ...props }: ComponentProps<"a">) {
  return (
    <Button
      className={`inline h-auto border-0 bg-transparent p-0 text-left font-[inherit] whitespace-normal underline-offset-4 hover:bg-transparent ${className}`}
      render={<a {...props} />}
    />
  );
}

const RouterLink = createLink(LinkAnchor);

/** A router link that looks like text. Agents only see links made from a Button. */
export const AppLink: LinkComponent<typeof LinkAnchor> = (props) => (
  <RouterLink {...props} />
);
