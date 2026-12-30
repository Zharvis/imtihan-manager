import {
  Slider as Primitive,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider";
import type { ComponentProps } from "react";
import { cn } from "./cn.ts";

interface SliderProps
  extends Omit<
    ComponentProps<typeof Primitive<number>>,
    "aria-label" | "children" | "className"
  > {
  "aria-label": string;
  className?: string;
}

/** One thumb on a track. The track is as dark as other controls' edges. */
export function Slider({
  "aria-label": label,
  className,
  ...props
}: SliderProps) {
  return (
    <Primitive thumbAlignment="edge" className={cn(className)} {...props}>
      <SliderControl className="h-8 cursor-pointer">
        <SliderTrack className="bg-(--ui-input)">
          <SliderIndicator className="bg-(--ui-foreground)" />
          <SliderThumb
            aria-label={label}
            className="size-5 border-2 border-(--ui-foreground) outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-(--ui-ring)"
          />
        </SliderTrack>
      </SliderControl>
    </Primitive>
  );
}
