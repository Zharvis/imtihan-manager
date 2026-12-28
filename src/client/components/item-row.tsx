import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { parseResponse } from "hono/client";
import type { ItemStatus } from "../../shared/schemas/item.ts";
import { api } from "../lib/api.ts";
import { itemsKey } from "../lib/queries.ts";
import { ErrorMessage } from "./error-message.tsx";
import { STATUS_OPTIONS } from "./item-status.ts";

interface ItemRowProps {
  item: { id: string; title: string; status: ItemStatus };
  organizationId: string;
}

export function ItemRow({ item, organizationId }: ItemRowProps) {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: itemsKey(organizationId) });
  const param = { id: item.id };
  const update = useMutation({
    mutationFn: (status: ItemStatus) =>
      parseResponse(api.items[":id"].$patch({ param, json: { status } })),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: () => parseResponse(api.items[":id"].$delete({ param })),
    onSuccess,
  });

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 grow basis-40 wrap-anywhere">{item.title}</span>
        <Select
          items={STATUS_OPTIONS}
          value={item.status}
          disabled={update.isPending}
          onValueChange={(status) => {
            if (status) update.mutate(status as ItemStatus);
          }}
        >
          <SelectTrigger aria-label={`Status of ${item.title}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent />
        </Select>
        <AlertDialog>
          <AlertDialogTrigger disabled={remove.isPending}>
            Delete<span className="sr-only"> {item.title}</span>
          </AlertDialogTrigger>
          <AlertDialogBackdrop />
          <AlertDialogContent>
            <AlertDialogTitle>Delete this item?</AlertDialogTitle>
            <AlertDialogDescription>
              “{item.title}” will be deleted for everyone in this organization.
            </AlertDialogDescription>
            <div className="mt-4 flex justify-end gap-2">
              <AlertDialogClose>Cancel</AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                data-variant="destructive"
                data-agent-confirm={`Deletes “${item.title}”`}
                onClick={() => remove.mutate()}
              >
                Delete forever
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <ErrorMessage error={update.error ?? remove.error} />
    </li>
  );
}
