import { cva } from "class-variance-authority";
import type { ComponentProps, JSXElementConstructor } from "react";

/** For buttons, and for the dialog triggers and closes that look like one. */
export const buttonClass = cva(
  "h-auto min-h-8 max-w-full shrink-0 py-1 whitespace-normal no-underline outline-offset-2 transition-colors duration-150 ease-out aria-[current=step]:border-(--ui-primary) aria-[current=step]:inset-ring aria-[current=step]:inset-ring-(--ui-primary)",
  {
    variants: {
      variant: {
        outline: "",
        solid:
          "hover:not-data-disabled:border-(--app-primary-hover) hover:not-data-disabled:bg-(--app-primary-hover)",
        destructive: "",
        quiet:
          "border-transparent bg-transparent text-(--ui-muted-foreground) hover:not-data-disabled:bg-(--ui-muted) hover:not-data-disabled:text-(--ui-foreground) data-open:bg-(--ui-muted) data-open:text-(--ui-foreground)",
      },
      size: {
        default: "",
        row: "min-h-9 pointer-coarse:min-h-11",
        large: "min-h-12 px-5 text-base",
        inset: "min-h-7 w-7 px-0",
      },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);

export type ButtonVariant =
  | "outline"
  | "solid"
  | "destructive"
  /** For what repeats in every row or group, so that those stand out instead. */
  | "quiet";
export type ButtonSize = "default" | "row" | "large" | "inset";

export const fieldClass = "transition-colors duration-150 ease-out";

/** A white panel. What's inside brings its own padding. */
export const surfaceClass =
  "rounded-[calc(var(--ui-radius)*1.5)] border border-(--ui-border) bg-(--ui-background)";

export const cardClass = `${surfaceClass} p-4`;

export const popupMotion =
  "transition-[opacity,scale] duration-150 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0 motion-safe:data-starting-style:scale-96 motion-safe:data-ending-style:scale-96";

export const backdropMotion =
  "transition-opacity duration-150 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0";

/** A part's props, without ui-sdk's `className` function, which `cn` can't merge. */
export type PartProps<T extends JSXElementConstructor<any>> = Omit<
  ComponentProps<T>,
  "className"
> & { className?: string };
