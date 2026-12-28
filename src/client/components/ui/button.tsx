import { createLink, type LinkComponent } from "@tanstack/react-router";
import {
  Button as Primitive,
  type ButtonProps as PrimitiveProps,
} from "@ui-sdk/react/button";
import type { ComponentProps } from "react";
import { cn } from "./cn.ts";
import { buttonClass, type ButtonVariant } from "./styles.ts";

interface ButtonProps extends Omit<PrimitiveProps, "className"> {
  variant?: ButtonVariant;
  className?: string;
}

/** Keeps focus while disabled, so a form's button doesn't lose it on submit. */
export function Button({
  variant = "outline",
  className,
  ...props
}: ButtonProps) {
  return (
    <Primitive
      focusableWhenDisabled
      data-variant={variant}
      className={cn(buttonClass({ variant }), className)}
      {...props}
    />
  );
}

interface ButtonAnchorProps extends ComponentProps<"a"> {
  variant?: ButtonVariant;
}

function ButtonAnchor({ variant, className, ...props }: ButtonAnchorProps) {
  return (
    <Button variant={variant} className={className} render={<a {...props} />} />
  );
}

const RouterButton = createLink(ButtonAnchor);

/** A router link that looks like a button. */
export const ButtonLink: LinkComponent<typeof ButtonAnchor> = (props) => (
  <RouterButton {...props} />
);
