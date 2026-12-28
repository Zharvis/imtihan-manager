import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ITEM_STATUSES } from "../../shared/schemas/item.js";
import { organization } from "./auth-schema.js";

// Better Auth tables, generated with its CLI.
export * from "./auth-schema.js";

// Tenant-scoped tables: each needs an indexed, non-null organizationId.
export const items = pgTable(
  "items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    status: text("status", { enum: ITEM_STATUSES }).notNull().default("todo"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("items_organizationId_createdAt_idx").on(
      table.organizationId,
      table.createdAt,
    ),
  ],
);
