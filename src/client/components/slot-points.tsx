import { SLOT_MINIMUM, SLOT_POINTS } from "../../shared/schemas/exam.ts";
import { slotMinimum, type MinimumRule } from "../../shared/scoring.ts";
import type { SlotPoints } from "../lib/slots.ts";
import { NumberField } from "./fields.tsx";
import { ChevronDownIcon } from "./ui/icons.tsx";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./ui/menu.tsx";

const QUICK_MAXIMUMS = [5, 10, 15, 20, 25];

interface SlotPointsFieldsProps {
  /** The slot, like "1. bölüm, 2. soru". */
  name: string;
  /** Unless it leaves the minimum to the slot, the slot only shows it. */
  rule: MinimumRule;
  value: SlotPoints;
  onChange: (value: SlotPoints) => void;
}

/** The fewest and most points a slot's question can earn, as two columns of its row. */
export function SlotPointsFields({
  name,
  rule,
  value: { minPoints, maxPoints },
  onChange,
}: SlotPointsFieldsProps) {
  const maximumLabel = `${name} en yüksek puanı`;
  return (
    <>
      <div className="w-20 sm:w-auto">
        <PhoneLabel>En düşük</PhoneLabel>
        <NumberField
          compact
          label={`${name} en düşük puanı`}
          visibleLabel={null}
          required={false}
          // An empty minimum is saved as 0.
          placeholder="0"
          {...SLOT_MINIMUM}
          disabled={!rule.hasMinimums || rule.minimumPercent !== null}
          value={slotMinimum(rule, { minPoints, maxPoints })}
          onValueChange={(next) => onChange({ minPoints: next, maxPoints })}
        />
      </div>
      <div className="w-26 sm:w-auto">
        <PhoneLabel>En yüksek</PhoneLabel>
        <div className="relative">
          <NumberField
            compact
            label={maximumLabel}
            visibleLabel={null}
            required={false}
            {...SLOT_POINTS}
            value={maxPoints}
            onValueChange={(next) => onChange({ minPoints, maxPoints: next })}
          />
          <Menu>
            <MenuTrigger
              variant="quiet"
              size="inset"
              aria-label={`${maximumLabel}: hazır değerler`}
              className="absolute inset-y-0.5 end-0.5"
            >
              <ChevronDownIcon />
            </MenuTrigger>
            <MenuContent align="end" className="min-w-26">
              {QUICK_MAXIMUMS.map((points) => (
                <MenuItem
                  key={points}
                  className="tabular-nums"
                  onSelect={() => onChange({ minPoints, maxPoints: points })}
                >
                  {points} puan
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
        </div>
      </div>
    </>
  );
}

/** Stands in for the column's title, which a phone has no room for. */
function PhoneLabel({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className="mb-1 block text-xs font-medium text-(--ui-muted-foreground) sm:hidden"
    >
      {children}
    </span>
  );
}
