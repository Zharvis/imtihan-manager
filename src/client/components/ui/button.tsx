import { createLink, type LinkComponent } from "@tanstack/react-router";
import {
  Button as Primitive,
  type ButtonProps as PrimitiveProps,
} from "@ui-sdk/react/button";
import type { ComponentProps } from "react";
import { cn } from "./cn.ts";
import { buttonClass, type ButtonSize, type ButtonVariant } from "./styles.ts";

interface ButtonProps extends Omit<PrimitiveProps, "className"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

/** Keeps focus while disabled, so a form's button doesn't lose it on submit. */
export function Button({
  variant = "outline",
  size,
  className,
  ...props
}: ButtonProps) {
  return (
    <Primitive
      focusableWhenDisabled
      data-variant={variant}
      className={cn(buttonClass({ variant, size }), className)}
      {...props}
    />
  );
}

interface ButtonAnchorProps extends ComponentProps<"a"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

function ButtonAnchor({
  variant,
  size,
  className,
  ...props
}: ButtonAnchorProps) {
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      render={<a {...props} />}
    />
  );
}

const RouterButton = createLink(ButtonAnchor);

/** A router link that looks like a button. */
export const ButtonLink: LinkComponent<typeof ButtonAnchor> = (props) => (
  <RouterButton {...props} />
);

/** Joins buttons into one, like an action and the arrow with its other kinds. */
export function ButtonGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      role="group"
      className={cn(
        // By type, because an open menu's popup is a child too.
        "flex [&>button:not(:first-of-type)]:-ms-px [&>button:not(:first-of-type)]:rounded-s-none [&>button:not(:last-of-type)]:rounded-e-none [&>button:hover]:z-1 [&>button:focus-visible]:z-1",
        className,
      )}
      {...props}
    />
  );
}
