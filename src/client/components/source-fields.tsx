import type { ReactNode } from "react";
import type { Source } from "../lib/pasted-list.ts";
import { SelectField, TextField } from "./fields.tsx";
import { Checkbox } from "./ui/checkbox.tsx";
import { FieldLegend, FieldSet } from "./ui/field.tsx";

const NONE = "none";
const TYPED = "typed";
const SAVED = "saved:";

/** The card where an import's columns are matched to what they hold. */
export function ColumnsCard({
  hasHeader,
  disabled,
  onHeaderChange,
  children,
}: {
  hasHeader: boolean;
  disabled: boolean;
  onHeaderChange: (hasHeader: boolean) => void;
  children: ReactNode;
}) {
  return (
    <FieldSet card>
      <FieldLegend>Sütunlar</FieldLegend>
      <label className="flex items-center gap-2">
        <Checkbox
          checked={hasHeader}
          disabled={disabled}
          onCheckedChange={(checked) => onHeaderChange(checked === true)}
        />
        İlk satır başlık
      </label>
      <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {children}
      </div>
    </FieldSet>
  );
}

/** Where one part of a list comes from: a column, one value or nowhere. */
export function SourceFields({
  label,
  required = false,
  noneLabel = "Boş bırak",
  source,
  columns,
  valueLabel,
  saved,
  disabled,
  onChange,
}: {
  label: string;
  /** Set for a part that must have a source. */
  required?: boolean;
  /** What having no source means. */
  noneLabel?: string;
  source: Source;
  columns: { value: string; label: string }[];
  /** Set for a part that can be typed once for the whole list. */
  valueLabel?: string;
  /** Names that already exist, to choose one for the whole list. */
  saved?: { label: string; names: string[] };
  disabled: boolean;
  onChange: (source: Source) => void;
}) {
  const typed =
    source && "value" in source && !source.saved ? source.value : null;
  const selected = !source
    ? NONE
    : "column" in source
      ? String(source.column)
      : source.saved
        ? SAVED + source.value
        : TYPED;
  return (
    <>
      <SelectField
        label={label}
        items={[
          ...(required ? [] : [{ value: NONE, label: noneLabel }]),
          ...(valueLabel ? [{ value: TYPED, label: "Elle yaz" }] : []),
          ...columns,
          ...(saved && saved.names.length > 0
            ? [
                {
                  type: "group" as const,
                  label: saved.label,
                  items: saved.names.map((name) => ({
                    value: SAVED + name,
                    label: name,
                  })),
                },
              ]
            : []),
        ]}
        value={required && !source ? null : selected}
        disabled={disabled}
        onValueChange={(value) => {
          if (!value || value === selected) return;
          onChange(
            value === NONE
              ? null
              : value === TYPED
                ? { value: "" }
                : value.startsWith(SAVED)
                  ? { value: value.slice(SAVED.length), saved: true }
                  : { column: Number(value) },
          );
        }}
      />
      {valueLabel && typed !== null && (
        <TextField
          label={valueLabel}
          autoComplete="off"
          maxLength={200}
          value={typed}
          disabled={disabled}
          onValueChange={(value: string) => onChange({ value })}
        />
      )}
    </>
  );
}
