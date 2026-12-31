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
