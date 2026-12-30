import type { QuestionPart, Source } from "../lib/question-rows.ts";
import { PART_LABELS } from "../lib/source-columns.ts";
import { SelectField, TextField } from "./fields.tsx";

const NONE = "none";
const TYPED = "typed";

/** Where one part of a list comes from: a column, one typed value or nowhere. */
export function SourceFields({
  part,
  source,
  columns,
  valueLabel,
  disabled,
  onChange,
}: {
  part: QuestionPart;
  source: Source;
  columns: { value: string; label: string }[];
  /** Set for a part that can be typed once for the whole list. */
  valueLabel?: string;
  disabled: boolean;
  onChange: (source: Source) => void;
}) {
  const typed = source && "value" in source ? source.value : null;
  const selected = !source
    ? NONE
    : "column" in source
      ? String(source.column)
      : TYPED;
  return (
    <>
      <SelectField
        label={PART_LABELS[part]}
        items={[
          ...(part === "text" ? [] : [{ value: NONE, label: "Boş bırak" }]),
          ...(valueLabel ? [{ value: TYPED, label: "Elle yaz" }] : []),
          ...columns,
        ]}
        value={part === "text" && !source ? null : selected}
        disabled={disabled}
        onValueChange={(value) => {
          if (!value || value === selected) return;
          onChange(
            value === NONE
              ? null
              : value === TYPED
                ? { value: "" }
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
