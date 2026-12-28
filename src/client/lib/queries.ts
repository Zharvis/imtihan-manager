import { queryOptions } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import type { ItemStatus } from "../../shared/schemas/item.ts";
import { api } from "./api.ts";
import { authClient } from "./auth.ts";

/** Better Auth returns errors instead of throwing them, which Query needs. */
export async function unwrap<T>(
  request: Promise<{ data: T; error: { message?: string } | null }>,
): Promise<NonNullable<T>> {
  const { data, error } = await request;
  if (error || data == null) {
    throw new Error(error?.message || "Something went wrong. Try again.");
  }
  return data;
}

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async () => {
    const { data, error } = await authClient.getSession();
    if (error) throw new Error(error.message || "Couldn't load your session");
    return data;
  },
  staleTime: 60_000,
});

export const organizationsQuery = queryOptions({
  queryKey: ["organizations"],
  queryFn: () => unwrap(authClient.organization.list()),
  staleTime: 60_000,
});

// Tenant data is keyed by organization so switching never shows another
// tenant's cached rows. The server takes the organization from the session.
export const itemsKey = (organizationId: string) =>
  ["org", organizationId, "items"] as const;

export const itemsQuery = (organizationId: string, status?: ItemStatus) =>
  queryOptions({
    queryKey: [...itemsKey(organizationId), { status }],
    queryFn: () => parseResponse(api.items.$get({ query: { status } })),
  });

export const membersQuery = (organizationId: string) =>
  queryOptions({
    queryKey: ["org", organizationId, "members"],
    queryFn: () =>
      unwrap(
        authClient.organization.getFullOrganization({
          query: { organizationId },
        }),
      ),
  });
