import { SLOT_MINIMUM, SLOT_POINTS } from "../../shared/schemas/exam.ts";
import type { SlotPoints } from "../lib/slots.ts";
import { NumberField } from "./fields.tsx";
import { Button } from "./ui/button.tsx";

const QUICK_MAXIMUMS = [5, 10, 15, 20, 25];

interface SlotPointsFieldsProps {
  /** The slot, like "1. bölüm, 2. soru". */
  name: string;
  value: SlotPoints;
  onChange: (value: SlotPoints) => void;
}

/** The fewest and most points a slot's question can earn. */
export function SlotPointsFields({
  name,
  value: { minPoints, maxPoints },
  onChange,
}: SlotPointsFieldsProps) {
  const maximumLabel = `${name} en yüksek puanı`;
  return (
    <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
      <NumberField
        label={`${name} en düşük puanı`}
        required={false}
        {...SLOT_MINIMUM}
        value={minPoints}
        onValueChange={(next) => onChange({ minPoints: next, maxPoints })}
      />
      <NumberField
        label={maximumLabel}
        required={false}
        {...SLOT_POINTS}
        value={maxPoints}
        onValueChange={(next) => onChange({ minPoints, maxPoints: next })}
      />
      <div className="flex flex-wrap gap-2">
        {QUICK_MAXIMUMS.map((points) => (
          <Button
            key={points}
            aria-label={`${maximumLabel}: ${points}`}
            className="tabular-nums"
            onClick={() => onChange({ minPoints, maxPoints: points })}
          >
            {points}
          </Button>
        ))}
      </div>
    </div>
  );
}
