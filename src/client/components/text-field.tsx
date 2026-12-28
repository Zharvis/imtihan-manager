import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import type { ComponentProps } from "react";

interface TextFieldProps extends ComponentProps<typeof Input> {
  label: string;
  name: string;
}

export function TextField({ label, name, ...props }: TextFieldProps) {
  return (
    <Field name={name}>
      <FieldLabel>{label}</FieldLabel>
      <Input {...props} />
      <FieldError />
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
      <FieldLabel>Password</FieldLabel>
      <PasswordInput required autoComplete={autoComplete}>
        <PasswordInputControl
          pattern={isNew ? ".{8,}" : undefined}
          title={isNew ? "Use at least 8 characters" : undefined}
        />
        <PasswordInputToggle aria-label="Show password" />
      </PasswordInput>
      <FieldError />
    </Field>
  );
}
