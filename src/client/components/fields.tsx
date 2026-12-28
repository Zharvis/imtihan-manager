import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Textarea } from "@ui-sdk/react/textarea";
import type { ComponentProps } from "react";

// The browser's own messages follow its language, not the page's.
function FieldErrors({ pattern }: { pattern?: string }) {
  return (
    <>
      <FieldError match="valueMissing">Bu alan zorunlu.</FieldError>
      <FieldError match="typeMismatch">
        Geçerli bir e-posta adresi girin.
      </FieldError>
      <FieldError match="patternMismatch">
        {pattern ?? "Bu alan boş bırakılamaz."}
      </FieldError>
    </>
  );
}

interface TextFieldProps extends ComponentProps<typeof Input> {
  label: string;
}

export function TextField({ label, name, ...props }: TextFieldProps) {
  return (
    <Field name={name}>
      <FieldLabel>{label}</FieldLabel>
      <Input {...props} />
      <FieldErrors />
    </Field>
  );
}

interface TextareaFieldProps extends ComponentProps<typeof Textarea> {
  label: string;
}

export function TextareaField({ label, ...props }: TextareaFieldProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Textarea {...props} />
      <FieldErrors />
    </Field>
  );
}

// Turkish groups digits with dots, so a typed "2.5" would silently become 25.
function acceptDecimalDot(input: HTMLInputElement | null) {
  if (!input) return;
  const replaceDot = (event: InputEvent) => {
    if (!event.data?.includes(".")) return;
    event.preventDefault();
    input.setRangeText(
      event.data.replaceAll(".", ","),
      input.selectionStart ?? 0,
      input.selectionEnd ?? 0,
      "end",
    );
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
  };
  input.addEventListener("beforeinput", replaceDot);
  return () => input.removeEventListener("beforeinput", replaceDot);
}

interface NumberFieldProps {
  label: string;
  description?: string;
  name?: string;
  min: number;
  max: number;
  step: number;
  defaultValue?: number;
  value?: number | null;
  onValueChange?: (value: number | null) => void;
}

export function NumberField({
  label,
  description,
  ...props
}: NumberFieldProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <NumberInput required format={{ useGrouping: false }} {...props}>
        <NumberInputGroup>
          <NumberInputDecrement aria-label="Azalt" />
          <NumberInputControl
            ref={acceptDecimalDot}
            className="w-20 text-center"
          />
          <NumberInputIncrement aria-label="Artır" />
        </NumberInputGroup>
      </NumberInput>
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldErrors />
    </Field>
  );
}

interface SelectFieldProps {
  label: string;
  items: { value: string; label: string }[];
  name?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  defaultValue?: string;
  value?: string | null;
  onValueChange?: (value: string | null) => void;
}

export function SelectField({
  label,
  placeholder = "Seçin",
  onValueChange,
  ...props
}: SelectFieldProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Select
        placeholder={placeholder}
        onValueChange={(value) => onValueChange?.(value as string | null)}
        {...props}
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent />
      </Select>
      <FieldErrors />
    </Field>
  );
}

export function PasswordField({
  autoComplete,
}: {
  autoComplete: "current-password" | "new-password";
}) {
  const isNew = autoComplete === "new-password";
  return (
    <Field name="password">
      <FieldLabel>Parola</FieldLabel>
      <PasswordInput required autoComplete={autoComplete}>
        <PasswordInputControl pattern={isNew ? ".{8,}" : undefined} />
        <PasswordInputToggle aria-label="Parolayı göster" />
      </PasswordInput>
      <FieldErrors pattern="En az 8 karakter kullanın." />
    </Field>
  );
}
