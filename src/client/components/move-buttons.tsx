import { Muted } from "./page.tsx";
import { Button } from "./ui/button.tsx";

interface MoveButtonsProps {
  /** Tells the buttons of one row apart from the next, like "2. bölüm". */
  name: string;
  /** Shown before the buttons, where it isn't clear what they move. */
  caption?: string;
  index: number;
  count: number;
  removeDisabled?: boolean;
  onMove: (to: number) => void;
  onRemove: () => void;
}

export function MoveButtons({
  name,
  caption,
  index,
  count,
  removeDisabled,
  onMove,
  onRemove,
}: MoveButtonsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {caption && <Muted>{caption}</Muted>}
      <Button
        disabled={index === 0}
        onClick={() => onMove(index - 1)}
      >
        Yukarı<span className="sr-only"> {name}</span>
      </Button>
      <Button
        disabled={index === count - 1}
        onClick={() => onMove(index + 1)}
      >
        Aşağı<span className="sr-only"> {name}</span>
      </Button>
      <Button disabled={removeDisabled} onClick={onRemove}>
        Kaldır<span className="sr-only"> {name}</span>
      </Button>
    </div>
  );
}
