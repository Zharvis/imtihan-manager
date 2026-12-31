import {
  Checkbox as Primitive,
  CheckboxGroup,
  CheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { fieldClass, type PartProps } from "./styles.ts";

export { CheckboxGroup };

export function Checkbox({
  className,
  ...props
}: Omit<PartProps<typeof Primitive>, "children">) {
  return (
    <Primitive
      className={cn(fieldClass, "outline-offset-2", className)}
      {...props}
    >
      <CheckboxIndicator />
    </Primitive>
  );
}

/** A checkbox in a box of its own, for a few short choices beside each other. */
export function CheckboxChip({
  children,
  ...props
}: Omit<PartProps<typeof Primitive>, "children" | "className"> & {
  children: ReactNode;
}) {
  return (
    <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-(--ui-radius) border border-(--ui-border) px-3 py-1 wrap-anywhere transition-colors duration-150 ease-out hover:not-has-data-disabled:bg-(--ui-muted) has-data-checked:border-(--ui-input) has-data-checked:font-medium has-data-disabled:cursor-not-allowed has-data-disabled:opacity-50 pointer-coarse:min-h-11">
      <Checkbox className="data-disabled:opacity-100" {...props} />
      {children}
    </label>
  );
}
