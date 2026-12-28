import type { ItemStatus } from "../../shared/schemas/item.ts";

export const STATUS_OPTIONS: { value: ItemStatus; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
];
