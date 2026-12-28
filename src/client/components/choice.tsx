import {
  SegmentedControl,
  SegmentedControlItem,
} from "./ui/segmented-control.tsx";
import { Select, SelectContent, SelectTrigger } from "./ui/select.tsx";

interface ChoiceProps {
  label: string;
  options: { value: string; label: string }[];
  value: string | null;
  onChange: (value: string) => void;
}

/** One press for a few options, a list for many. */
export function Choice({ label, options, value, onChange }: ChoiceProps) {
  const handleChange = (next: unknown) => {
    if (typeof next === "string" && next !== value) onChange(next);
  };
  if (options.length > 11) {
    return (
      <Select
        items={options}
        value={value}
        placeholder="Seçin"
        onValueChange={handleChange}
      >
        <SelectTrigger aria-label={label} />
        <SelectContent />
      </Select>
    );
  }
  return (
    <SegmentedControl
      aria-label={label}
      value={value}
      onValueChange={handleChange}
    >
      {options.map((option) => (
        <SegmentedControlItem key={option.value} value={option.value}>
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
