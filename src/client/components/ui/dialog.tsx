import {
  Dialog,
  DialogBackdrop,
  DialogClose as ClosePrimitive,
  DialogContent as ContentPrimitive,
  DialogTitle as TitlePrimitive,
  DialogTrigger as TriggerPrimitive,
} from "@ui-sdk/react/dialog";
import type { ComponentProps, JSXElementConstructor } from "react";
import { cn } from "./cn.ts";
import {
  backdropMotion,
  buttonClass,
  popupMotion,
  type ButtonVariant,
  type PartProps,
} from "./styles.ts";

export { Dialog };

type ButtonLike<T extends JSXElementConstructor<any>> = PartProps<T> & {
  variant?: ButtonVariant;
};

export function DialogTrigger({
  variant = "outline",
  className,
  ...props
}: ButtonLike<typeof TriggerPrimitive>) {
  return (
    <TriggerPrimitive
      data-variant={variant}
      className={cn(buttonClass({ variant }), className)}
      {...props}
    />
  );
}

export function DialogClose({
  variant = "outline",
  className,
  ...props
}: ButtonLike<typeof ClosePrimitive>) {
  return (
    <ClosePrimitive
      data-variant={variant}
      className={cn(buttonClass({ variant }), className)}
      {...props}
    />
  );
}

/** The panel, with the backdrop behind it. */
export function DialogContent({
  className,
  ...props
}: PartProps<typeof ContentPrimitive>) {
  return (
    <>
      <DialogBackdrop className={backdropMotion} />
      <ContentPrimitive className={cn(popupMotion, className)} {...props} />
    </>
  );
}

export function DialogTitle({
  className,
  ...props
}: PartProps<typeof TitlePrimitive>) {
  return <TitlePrimitive className={cn("text-lg", className)} {...props} />;
}

export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-wrap justify-end gap-2", className)}
      {...props}
    />
  );
}
