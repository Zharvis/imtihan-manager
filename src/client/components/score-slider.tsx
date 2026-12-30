import { useRef, useState } from "react";
import { formatPoints } from "../lib/format.ts";
import { Button } from "./ui/button.tsx";
import { Slider } from "./ui/slider.tsx";

interface ScoreSliderProps {
  label: string;
  max: number;
  step: number;
  /** Null until it's scored, which isn't the same as 0. */
  value: number | null;
  onChange: (value: number) => void;
}

/** For a score with too many options for a row of buttons. Saves on release. */
export function ScoreSlider({
  label,
  max,
  step,
  value,
  onChange,
}: ScoreSliderProps) {
  // Where the thumb is while it moves. Null when it's where the value is.
  const [draft, setDraft] = useState<number | null>(null);
  const moved = useRef(false);
  const shown = draft ?? value;

  function save(next: number) {
    setDraft(next);
    if (next !== value) onChange(next);
  }

  return (
    <div className="flex items-center gap-3">
      {/* An unscored thumb already sits at 0, so the keyboard can't choose it. */}
      <Button aria-label={`${label}: 0`} onClick={() => save(0)}>
        0
      </Button>
      <Slider
        aria-label={label}
        className="min-w-0 grow"
        max={max}
        step={step}
        value={shown ?? 0}
        format={(points) =>
          shown === null ? "puanlanmadı" : formatPoints(points)
        }
        onPointerDownCapture={() => {
          moved.current = false;
        }}
        onValueChange={(next) => {
          moved.current = true;
          setDraft(next === (value ?? 0) ? null : next);
        }}
        onValueCommit={save}
        // The slider doesn't report a press where the thumb already is.
        onClick={() => {
          if (!moved.current && value === null) save(0);
        }}
      />
      <output className="min-w-20 text-end font-semibold tabular-nums">
        {shown === null ? "–" : formatPoints(shown)} / {formatPoints(max)}
      </output>
    </div>
  );
}
