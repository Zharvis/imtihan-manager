import {
  useCallback,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { Muted } from "./page.tsx";
import { Button } from "./ui/button.tsx";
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
import { Switch } from "./ui/switch.tsx";

// The browser's own messages follow its language, not the page's.
function FieldErrors({
  pattern,
  problem,
}: {
  pattern?: string;
  problem?: string | null;
}) {
  return (
    <>
      <FieldError match="customError">{problem}</FieldError>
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

/** Makes a control invalid for a reason the browser doesn't know. */
function useProblem<T extends HTMLInputElement | HTMLTextAreaElement>(
  problem: string | null | undefined,
) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => ref.current?.setCustomValidity(problem ?? ""));
  return ref;
}

interface LabelProps {
  /** Names the control, so it must tell it apart from the rest of the page. */
  label: string;
  /**
   * Shown instead, where the place already says which one it is, like "Adı" in
   * a row. The label should contain it. Null shows none.
   */
  visibleLabel?: string | null;
}

function VisibleLabel({ label, visibleLabel = label }: LabelProps) {
  return visibleLabel && <FieldLabel>{visibleLabel}</FieldLabel>;
}

/** The control's own name, where the visible label isn't enough. */
const nameOf = ({ label, visibleLabel }: LabelProps) =>
  visibleLabel === undefined ? undefined : label;

interface Insert {
  label: ReactNode;
  text: string;
}

/** Puts a text where the cursor is in a field. */
function InsertButton({
  fieldRef,
  insert: { label, text },
  value,
  maxLength = Infinity,
}: {
  fieldRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  insert: Insert;
  value: unknown;
  maxLength?: number;
}) {
  const isFull = String(value ?? "").length + text.length > maxLength;
  function insertText() {
    const field = fieldRef.current!;
    const end = field.value.length;
    field.setRangeText(
      text,
      field.selectionStart ?? end,
      field.selectionEnd ?? end,
      "end",
    );
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    field.focus();
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button disabled={isFull} onClick={insertText}>
        {label}
      </Button>
      {isFull && <Muted>Metin dolu. Eklemek için kısaltın.</Muted>}
    </div>
  );
}

interface TextFieldProps extends Omit<InputProps, "ref">, LabelProps {
  description?: string;
  /** A button that puts this text where the cursor is. */
  insert?: Insert;
}

export function TextField({
  label,
  visibleLabel,
  description,
  name,
  insert,
  ...props
}: TextFieldProps) {
  const ref = useRef<HTMLInputElement>(null);
  const field = (
    <Field name={name}>
      <VisibleLabel label={label} visibleLabel={visibleLabel} />
      <Input
        ref={ref}
        aria-label={nameOf({ label, visibleLabel })}
        {...props}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldErrors />
    </Field>
  );
  if (!insert) return field;
  return (
    <div className="flex flex-col gap-2">
      {field}
      <InsertButton
        fieldRef={ref}
        insert={insert}
        value={props.value}
        maxLength={props.maxLength}
      />
    </div>
  );
}

interface TextareaFieldProps
  extends Omit<TextareaProps, "ref">, LabelProps {
  description?: string;
  /** What's wrong with the text, shown once someone tries to save it. */
  problem?: string | null;
  /** A button that puts this text where the cursor is. */
  insert?: Insert;
}

export function TextareaField({
  label,
  visibleLabel,
  description,
  problem,
  insert,
  ...props
}: TextareaFieldProps) {
  const ref = useProblem<HTMLTextAreaElement>(problem);
  const field = (
    <Field>
      <VisibleLabel label={label} visibleLabel={visibleLabel} />
      <Textarea
        ref={ref}
        aria-label={nameOf({ label, visibleLabel })}
        {...props}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldErrors problem={problem} />
    </Field>
  );
  if (!insert) return field;
  return (
    <div className="flex flex-col gap-2">
      {field}
      <InsertButton
        fieldRef={ref}
        insert={insert}
        value={props.value}
        maxLength={props.maxLength}
      />
    </div>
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

interface NumberFieldProps extends LabelProps {
  description?: string;
  name?: string;
  min: number;
  max: number;
  step: number;
  /** What's wrong with the value, shown once someone tries to save it. */
  problem?: string | null;
  /** True unless told otherwise. */
  required?: boolean;
  disabled?: boolean;
  /** Only the box to type in, for a row of a table. The arrow keys still step. */
  compact?: boolean;
  placeholder?: string;
  defaultValue?: number;
  value?: number | null;
  onValueChange?: (value: number | null) => void;
}

export function NumberField({
  label,
  visibleLabel,
  description,
  problem,
  ...props
}: NumberFieldProps) {
  const ref = useProblem<HTMLInputElement>(problem);
  const controlRef = useCallback(
    (input: HTMLInputElement | null) => {
      ref.current = input;
      return acceptDecimalDot(input);
    },
    [ref],
  );
  return (
    <Field>
      <VisibleLabel label={label} visibleLabel={visibleLabel} />
      <NumberInput
        aria-label={nameOf({ label, visibleLabel })}
        required
        format={{ useGrouping: false }}
        controlRef={controlRef}
        {...props}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldErrors problem={problem} />
    </Field>
  );
}

interface SwitchFieldProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function SwitchField({ label, ...props }: SwitchFieldProps) {
  return (
    <label className="flex items-center gap-2 self-start">
      <Switch {...props} />
      {label}
    </label>
  );
}

interface SelectOption {
  value: string;
  label: string;
}

type SelectItems = (
  | SelectOption
  | { type: "group"; label: string; items: SelectOption[] }
)[];

interface SelectFieldProps extends LabelProps {
  items: SelectItems;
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
  visibleLabel,
  placeholder = "Seçin",
  onValueChange,
  ...props
}: SelectFieldProps) {
  return (
    <Field>
      <VisibleLabel label={label} visibleLabel={visibleLabel} />
      <Select
        placeholder={placeholder}
        onValueChange={(value) => onValueChange?.(value as string | null)}
        {...props}
      >
        <SelectTrigger aria-label={nameOf({ label, visibleLabel })} />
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
