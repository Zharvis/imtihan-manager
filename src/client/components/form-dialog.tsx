import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { useState, type ReactNode } from "react";
import { useOrgMutation } from "../lib/organization.ts";
import { ErrorMessage } from "./error-message.tsx";

interface FormDialogProps {
  trigger: ReactNode;
  title: string;
  solid?: boolean;
  /** The dialog closes once this resolves. */
  onSubmit: (data: FormData) => Promise<unknown>;
  children: ReactNode;
}

export function FormDialog({
  trigger,
  title,
  solid,
  onSubmit,
  children,
}: FormDialogProps) {
  const [open, setOpen] = useState(false);
  const save = useOrgMutation(onSubmit);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) save.reset();
      }}
    >
      <DialogTrigger data-variant={solid ? "solid" : undefined}>
        {trigger}
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate(new FormData(event.currentTarget), {
              onSuccess: () => setOpen(false),
            });
          }}
        >
          {children}
          <ErrorMessage error={save.error} />
          <div className="flex justify-end gap-2">
            <DialogClose>Vazgeç</DialogClose>
            <Button
              type="submit"
              data-variant="solid"
              disabled={save.isPending}
              focusableWhenDisabled
            >
              Kaydet
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
