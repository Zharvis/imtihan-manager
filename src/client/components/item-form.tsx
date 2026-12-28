import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { parseResponse } from "hono/client";
import { api } from "../lib/api.ts";
import { itemsKey } from "../lib/queries.ts";
import { ErrorMessage } from "./error-message.tsx";
import { TextField } from "./text-field.tsx";

export function ItemForm({ organizationId }: { organizationId: string }) {
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: (title: string) =>
      parseResponse(api.items.$post({ json: { title } })),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: itemsKey(organizationId) }),
  });

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const title = String(new FormData(form).get("title"));
        create.mutate(title, { onSuccess: () => form.reset() });
      }}
    >
      <div className="flex items-start gap-2">
        <div className="grow">
          <TextField
            label="New item"
            name="title"
            required
            maxLength={200}
            pattern=".*\S.*"
            autoComplete="off"
          />
        </div>
        <Button
          type="submit"
          data-variant="solid"
          className="mt-6.5"
          disabled={create.isPending}
          focusableWhenDisabled
        >
          Add item
        </Button>
      </div>
      <ErrorMessage error={create.error} />
    </form>
  );
}
