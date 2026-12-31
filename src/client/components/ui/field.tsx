import {
  Field,
  FieldDescription as DescriptionPrimitive,
  FieldError as ErrorPrimitive,
  FieldLabel as LabelPrimitive,
  FieldLegend as LegendPrimitive,
  FieldSet as SetPrimitive,
} from "@ui-sdk/react/field";
import { cn } from "./cn.ts";
import { cardClass, type PartProps } from "./styles.ts";

export { Field };

export function FieldLabel({ className, ...props }: PartProps<typeof LabelPrimitive>) {
  return <LabelPrimitive className={cn("text-sm", className)} {...props} />;
}

export function FieldDescription({
  className,
  ...props
}: PartProps<typeof DescriptionPrimitive>) {
  return <DescriptionPrimitive className={cn("text-sm", className)} {...props} />;
}

export function FieldError({ className, ...props }: PartProps<typeof ErrorPrimitive>) {
  return <ErrorPrimitive className={cn("text-sm", className)} {...props} />;
}

interface FieldSetProps extends PartProps<typeof SetPrimitive> {
  /** Draws a card around the group. */
  card?: boolean;
}

export function FieldSet({ card, className, ...props }: FieldSetProps) {
  return (
    <SetPrimitive
      className={cn(card && ["gap-4", cardClass], className)}
      {...props}
    />
  );
}

// Floating takes a legend off its fieldset's top border and into the layout.
export function FieldLegend({
  label,
  className,
  ...props
}: PartProps<typeof LegendPrimitive> & {
  /** Looks like the labels of the fields beside its group, not like a title. */
  label?: boolean;
}) {
  return (
    <LegendPrimitive
      className={cn(
        "float-left mb-0 text-sm",
        label ? "font-medium" : "font-semibold",
        className,
      )}
      {...props}
    />
  );
}
