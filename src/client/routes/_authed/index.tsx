import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { z } from "zod";
import {
  itemStatusSchema,
  type ItemStatus,
} from "../../../shared/schemas/item.ts";
import { ErrorMessage } from "../../components/error-message.tsx";
import { ItemForm } from "../../components/item-form.tsx";
import { ItemRow } from "../../components/item-row.tsx";
import { STATUS_OPTIONS } from "../../components/item-status.ts";
import { useOrganization } from "../../lib/organization.ts";
import { itemsQuery } from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/")({
  validateSearch: z.object({
    status: itemStatusSchema.optional().catch(undefined),
  }),
  component: Dashboard,
});

function Dashboard() {
  const { status } = Route.useSearch();
  const navigate = Route.useNavigate();
  const organization = useOrganization();
  const items = useQuery(itemsQuery(organization.id, status));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{organization.name} items</h1>
      <ItemForm key={organization.id} organizationId={organization.id} />
      <SegmentedControl
        aria-label="Filter by status"
        className="self-start"
        value={status ?? "all"}
        onValueChange={(value) =>
          navigate({
            search: {
              status:
                !value || value === "all" ? undefined : (value as ItemStatus),
            },
          })
        }
      >
        <SegmentedControlIndicator />
        <SegmentedControlItem value="all">All</SegmentedControlItem>
        {STATUS_OPTIONS.map((option) => (
          <SegmentedControlItem key={option.value} value={option.value}>
            {option.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <ErrorMessage error={items.error} />
      {items.isPending && <p>Loading items…</p>}
      {items.data?.length === 0 && (
        <p className="text-(--ui-muted-foreground)">
          {status ? "No items with this status." : "No items yet."}
        </p>
      )}
      {items.data && items.data.length > 0 && (
        <ul
          aria-label="Items"
          className="divide-y divide-(--ui-border) border-y border-(--ui-border)"
        >
          {items.data.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              organizationId={organization.id}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
