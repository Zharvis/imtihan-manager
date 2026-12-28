import { useState, type ReactNode } from "react";
import { useOrgMutation } from "../lib/organization.ts";
import { ErrorMessage } from "./error-message.tsx";
import { Button } from "./ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog.tsx";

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
      <DialogTrigger variant={solid ? "solid" : "outline"}>
        {trigger}
      </DialogTrigger>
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
          <DialogFooter>
            <DialogClose>Vazgeç</DialogClose>
            <Button
              type="submit"
              variant="solid"
              disabled={save.isPending}
            >
              Kaydet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
