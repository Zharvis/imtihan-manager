import { eq } from "drizzle-orm";
import type { Database } from "./index.js";
import { organization } from "./schema.js";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Makes the organization's additions wait for each other. */
export const lockOrganization = (tx: Transaction, organizationId: string) =>
  tx
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .for("no key update");
