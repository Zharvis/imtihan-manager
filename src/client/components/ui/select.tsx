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
import { cn } from "./cn.ts";
import { fieldClass, popupMotion, type PartProps } from "./styles.ts";

export { Select, SelectItem, SelectList };

export function SelectTrigger({
  className,
  ...props
}: Omit<PartProps<typeof TriggerPrimitive>, "children">) {
  return (
    <TriggerPrimitive className={cn(fieldClass, className)} {...props}>
      <SelectValue />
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
