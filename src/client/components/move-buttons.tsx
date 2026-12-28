import { Button } from "@ui-sdk/react/button";
import { Muted } from "./page.tsx";

interface MoveButtonsProps {
  /** Tells the buttons of one row apart from the next, like "2. bölüm". */
  name: string;
  /** Shown before the buttons, where it isn't clear what they move. */
  caption?: string;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
}

export function MoveButtons({
  name,
  caption,
  index,
  count,
  onMove,
  onRemove,
}: MoveButtonsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {caption && <Muted>{caption}</Muted>}
      <Button
        disabled={index === 0}
        focusableWhenDisabled
        onClick={() => onMove(index - 1)}
      >
        Yukarı<span className="sr-only"> {name}</span>
      </Button>
      <Button
        disabled={index === count - 1}
        focusableWhenDisabled
        onClick={() => onMove(index + 1)}
      >
        Aşağı<span className="sr-only"> {name}</span>
      </Button>
      <Button onClick={onRemove}>
        Kaldır<span className="sr-only"> {name}</span>
      </Button>
    </div>
  );
}
