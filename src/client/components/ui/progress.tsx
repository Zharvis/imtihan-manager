import {
  Progress as Primitive,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";

/** How many of a number of things are done, as a bar with both numbers. */
export function Progress({
  label,
  value,
  total,
}: {
  label: string;
  value: number;
  total: number;
}) {
  return (
    <Primitive
      value={value}
      max={Math.max(total, 1)}
      getValueLabel={() => `${value} / ${total}`}
    >
      <ProgressLabel className="font-medium wrap-anywhere">
        <bdi>{label}</bdi>
      </ProgressLabel>
      <ProgressValue className="tabular-nums">{`${value} / ${total}`}</ProgressValue>
      <ProgressTrack className="h-1.5 rounded-full bg-(--ui-border)">
        <ProgressIndicator />
      </ProgressTrack>
    </Primitive>
  );
}
