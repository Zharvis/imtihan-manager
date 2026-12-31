import { Input as InputPrimitive } from "@ui-sdk/react/input";
import {
  NumberInput as NumberPrimitive,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import {
  PasswordInput as PasswordPrimitive,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { Textarea as TextareaPrimitive } from "@ui-sdk/react/textarea";
import type { ComponentProps, Ref } from "react";
import { cn } from "./cn.ts";
import { SearchIcon } from "./icons.tsx";
import { fieldClass, type PartProps } from "./styles.ts";

export type InputProps = PartProps<typeof InputPrimitive>;

/** Follows the direction of what's typed, like the text area below. */
export function Input({ className, ...props }: InputProps) {
  return <InputPrimitive dir="auto" className={cn(fieldClass, className)} {...props} />;
}

/** Give it a name with `aria-label`; the icon alone says nothing to a screen reader. */
export function SearchInput({ className, ...props }: InputProps) {
  return (
    <div className={cn("group/search relative", className)}>
      <span className="pointer-events-none absolute inset-y-0 start-2.5 flex items-center text-(--ui-muted-foreground) group-has-disabled/search:opacity-50">
        <SearchIcon />
      </span>
      <Input type="search" className="ps-8" {...props} />
    </div>
  );
}

export type TextareaProps = PartProps<typeof TextareaPrimitive>;

export function Textarea({ className, ...props }: TextareaProps) {
  return <TextareaPrimitive dir="auto" className={cn(fieldClass, className)} {...props} />;
}

interface NumberInputProps
  extends Omit<ComponentProps<typeof NumberPrimitive>, "children"> {
  controlRef?: Ref<HTMLInputElement>;
  /** Leaves out the step buttons. */
  compact?: boolean;
  placeholder?: string;
}

export function NumberInput({
  controlRef,
  compact,
  placeholder,
  "aria-label": label,
  ...props
}: NumberInputProps) {
  const control = (
    <NumberInputControl
      ref={controlRef}
      aria-label={label}
      placeholder={placeholder}
      className={cn(
        fieldClass,
        // web.css dims only the step buttons.
        "disabled:cursor-not-allowed disabled:opacity-50",
        compact ? "w-full px-2.5" : "w-20",
      )}
    />
  );
  if (compact) {
    return (
      <NumberPrimitive {...props}>
        <NumberInputGroup className="flex">{control}</NumberInputGroup>
      </NumberPrimitive>
    );
  }
  return (
    <NumberPrimitive {...props}>
      <NumberInputGroup>
        <NumberInputDecrement aria-label="Azalt" className={fieldClass} />
        {control}
        <NumberInputIncrement aria-label="Artır" className={fieldClass} />
      </NumberInputGroup>
    </NumberPrimitive>
  );
}

interface PasswordInputProps
  extends Omit<ComponentProps<typeof PasswordPrimitive>, "children"> {
  pattern?: string;
}

export function PasswordInput({ pattern, ...props }: PasswordInputProps) {
  return (
    <PasswordPrimitive {...props}>
      <PasswordInputControl pattern={pattern} className={fieldClass} />
      <PasswordInputToggle
        aria-label="Parolayı göster"
        // The disabled field around it is dimmed already.
        className={cn(fieldClass, "data-disabled:opacity-100")}
      />
    </PasswordPrimitive>
  );
}
