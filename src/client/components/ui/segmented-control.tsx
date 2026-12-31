import {
  SegmentedControl as Primitive,
  SegmentedControlItem as ItemPrimitive,
} from "@ui-sdk/react/segmented-control";
import { cn } from "./cn.ts";
import { fieldClass, type PartProps } from "./styles.ts";

export function SegmentedControl({
  className,
  ...props
}: PartProps<typeof Primitive>) {
  return (
    <Primitive
      className={cn("max-w-full flex-wrap self-start", className)}
      {...props}
    />
  );
}

// Neutral, because it also shows scores, which must never look good or bad.
// The item is filled itself, not by the sliding indicator, so a score shows at once.
export function SegmentedControlItem({
  className,
  ...props
}: PartProps<typeof ItemPrimitive>) {
  return (
    <ItemPrimitive
      className={cn(
        fieldClass,
        // A disabled control already dims its items.
        "[[data-slot=segmented-control][data-disabled]_&]:opacity-100",
        "tabular-nums outline-offset-1 focus-visible:z-2 hover:not-data-checked:not-data-disabled:bg-(--ui-background) data-checked:bg-(--ui-foreground) data-checked:text-(--ui-background)",
        className,
      )}
      {...props}
    />
  );
}
