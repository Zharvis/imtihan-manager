import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose as ClosePrimitive,
  AlertDialogContent as ContentPrimitive,
  AlertDialogDescription,
  AlertDialogTitle as TitlePrimitive,
  AlertDialogTrigger as TriggerPrimitive,
} from "@ui-sdk/react/alert-dialog";
import type { ComponentProps, JSXElementConstructor } from "react";
import { cn } from "./cn.ts";
import {
  backdropMotion,
  buttonClass,
  popupMotion,
  type ButtonVariant,
  type PartProps,
} from "./styles.ts";

export { AlertDialog, AlertDialogDescription };

type ButtonLike<T extends JSXElementConstructor<any>> = PartProps<T> & {
  variant?: ButtonVariant;
};

export function AlertDialogTrigger({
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

export function AlertDialogClose({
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
export function AlertDialogContent({
  className,
  ...props
}: PartProps<typeof ContentPrimitive>) {
  return (
    <>
      <AlertDialogBackdrop className={backdropMotion} />
      <ContentPrimitive className={cn(popupMotion, className)} {...props} />
    </>
  );
}

export function AlertDialogTitle({
  className,
  ...props
}: PartProps<typeof TitlePrimitive>) {
  return <TitlePrimitive className={cn("text-lg", className)} {...props} />;
}

export function AlertDialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-wrap justify-end gap-2", className)}
      {...props}
    />
  );
}
