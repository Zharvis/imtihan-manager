import {
  SegmentedControl,
  SegmentedControlItem,
} from "./ui/segmented-control.tsx";

interface ChoiceProps {
  label: string;
  options: { value: string; label: string }[];
  value: string | null;
  onChange: (value: string) => void;
}

/** One press, for a few options. */
export function Choice({ label, options, value, onChange }: ChoiceProps) {
  const handleChange = (next: unknown) => {
    if (typeof next === "string" && next !== value) onChange(next);
  };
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
