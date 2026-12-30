import {
  Select,
  SelectContent as ContentPrimitive,
  SelectEmpty as EmptyPrimitive,
  SelectInput as InputPrimitive,
  SelectItem,
  SelectList,
  SelectTrigger as TriggerPrimitive,
  SelectValue,
} from "@ui-sdk/react/select";
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { fieldClass, popupMotion, type PartProps } from "./styles.ts";

export { Select, SelectItem, SelectList };

/** Shows the value, unless it's given a text of its own. */
export function SelectTrigger({
  className,
  children = <SelectValue className="min-w-0 truncate" />,
  ...props
}: Omit<PartProps<typeof TriggerPrimitive>, "children"> & {
  children?: ReactNode;
}) {
  return (
    <TriggerPrimitive className={cn(fieldClass, "[&>svg]:shrink-0", className)} {...props}>
      {children}
    </TriggerPrimitive>
  );
}

export function SelectContent({
  className,
  ...props
}: PartProps<typeof ContentPrimitive>) {
  return (
    <ContentPrimitive
      className={cn(popupMotion, "origin-(--transform-origin)", className)}
      {...props}
    />
  );
}

/** Filters the list. Goes first inside the content. */
export function SelectInput({
  className,
  ...props
}: PartProps<typeof InputPrimitive>) {
  return (
    <InputPrimitive
      className={cn(
        fieldClass,
        "mb-1 h-8 w-full rounded-(--ui-radius) border border-(--ui-input) bg-(--ui-background) px-2 placeholder:text-(--ui-muted-foreground)",
        className,
      )}
      {...props}
    />
  );
}

export function SelectEmpty({
  className,
  ...props
}: PartProps<typeof EmptyPrimitive>) {
  return (
    <EmptyPrimitive
      className={cn("text-(--ui-muted-foreground) not-empty:p-2", className)}
      {...props}
    />
  );
}
