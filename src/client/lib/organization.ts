import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createContext, use } from "react";
import { orgKey } from "./queries.ts";

export const OrganizationContext = createContext<{
  id: string;
  name: string;
  userId: string;
  /** Only hides controls. The server enforces the permission. */
  isAdmin: boolean;
} | null>(null);

/** The active organization, for components under the _authed layout. */
export function useOrganization() {
  const organization = use(OrganizationContext);
  if (!organization) throw new Error("No active organization");
  return organization;
}

/** A mutation that refreshes the organization's data when it settles. */
export function useOrgMutation<TInput = void, TResult = unknown>(
  mutationFn: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  const { id } = useOrganization();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: orgKey(id) }),
  });
}
