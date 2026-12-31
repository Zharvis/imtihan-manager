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
      <SliderControl className="h-8 cursor-pointer data-disabled:cursor-not-allowed">
        {/* web.css dims only the thumb. The track holds it, so it dims both. */}
        <SliderTrack className="bg-(--ui-input) data-disabled:opacity-50">
          <SliderIndicator className="bg-(--ui-foreground)" />
          <SliderThumb
            aria-label={label}
            className="size-5 border-2 border-(--ui-foreground) outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-(--ui-ring) data-disabled:opacity-100"
          />
        </SliderTrack>
      </SliderControl>
    </Primitive>
  );
}
