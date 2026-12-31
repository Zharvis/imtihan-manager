import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./ui/alert-dialog.tsx";

interface ConfirmButtonProps {
  children: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
  /** How the trigger looks. Solid is for a page's main action. */
  variant?: "outline" | "solid" | "quiet";
  destructive?: boolean;
}

export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  onConfirm,
  disabled,
  variant,
  destructive = true,
}: ConfirmButtonProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        disabled={disabled}
        variant={variant}
      >
        {children}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogClose>Vazgeç</AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            variant={destructive ? "destructive" : "solid"}
            data-agent-confirm={`${title} ${description}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogClose>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
