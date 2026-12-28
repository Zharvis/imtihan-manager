import { z } from "zod";

export const ITEM_STATUSES = ["todo", "in_progress", "done"] as const;

export const itemStatusSchema = z.enum(ITEM_STATUSES);
export type ItemStatus = z.infer<typeof itemStatusSchema>;

const titleSchema = z.string().trim().min(1).max(200);

export const itemIdSchema = z.object({ id: z.uuid() });

export const createItemSchema = z.object({
  title: titleSchema,
  status: itemStatusSchema.default("todo"),
});

export const updateItemSchema = z
  .object({
    title: titleSchema.optional(),
    status: itemStatusSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "Provide at least one field to update",
  });

export const itemFilterSchema = z.object({
  status: itemStatusSchema.optional(),
});
