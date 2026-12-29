import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "./ui/field.tsx";
import {
  Input,
  NumberInput,
  PasswordInput,
  Textarea,
  type InputProps,
  type TextareaProps,
} from "./ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectList,
  SelectTrigger,
} from "./ui/select.tsx";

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

interface TextFieldProps extends InputProps {
  label: string;
  description?: string;
}

export function TextField({
  label,
  description,
  name,
  ...props
}: TextFieldProps) {
  return (
    <Field name={name}>
      <FieldLabel>{label}</FieldLabel>
      <Input {...props} />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldErrors />
    </Field>
  );
}

interface TextareaFieldProps extends TextareaProps {
  label: string;
  description?: string;
}

export function TextareaField({
  label,
  description,
  ...props
}: TextareaFieldProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Textarea {...props} />
      {description && <FieldDescription>{description}</FieldDescription>}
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
  /** True unless told otherwise. */
  required?: boolean;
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
      <NumberInput
        required
        format={{ useGrouping: false }}
        controlRef={acceptDecimalDot}
        {...props}
      />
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
        <SelectTrigger />
        <SelectContent />
      </Select>
      <FieldErrors />
    </Field>
  );
}

interface SearchSelectFieldProps {
  label: string;
  searchLabel: string;
  empty: string;
  items: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  value: string | null;
  onValueChange: (value: string | null) => void;
}

/** A select for a long list, with a box that filters it. */
export function SearchSelectField({
  label,
  searchLabel,
  empty,
  items,
  placeholder = "Seçin",
  onValueChange,
  ...props
}: SearchSelectFieldProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Select
        placeholder={placeholder}
        itemToLabel={(id) =>
          items.find(({ value }) => value === id)?.label ?? ""
        }
        announcement={(change) =>
          change.type === "results" ? `${change.count} sonuç` : null
        }
        onValueChange={(value) => onValueChange(value as string | null)}
        {...props}
      >
        <SelectTrigger />
        <SelectContent>
          <SelectInput aria-label={searchLabel} placeholder={`${searchLabel}…`} />
          <SelectEmpty>{empty}</SelectEmpty>
          <SelectList>
            {items.map(({ value, label }) => (
              <SelectItem key={value} value={value} label={label}>
                {label}
              </SelectItem>
            ))}
          </SelectList>
        </SelectContent>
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
      <PasswordInput
        required
        autoComplete={autoComplete}
        pattern={isNew ? ".{8,}" : undefined}
      />
      <FieldErrors pattern="En az 8 karakter kullanın." />
    </Field>
  );
}
