import { createContext, use } from "react";

export const OrganizationContext = createContext<{
  id: string;
  name: string;
} | null>(null);

/** The active organization, for components under the _authed layout. */
export function useOrganization() {
  const organization = use(OrganizationContext);
  if (!organization) throw new Error("No active organization");
  return organization;
}
