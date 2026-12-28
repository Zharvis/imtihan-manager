import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "./cn.ts";

const statusClass = cva("border", {
  variants: {
    status: {
      neutral:
        "border-(--ui-border) bg-(--ui-muted) text-(--ui-muted-foreground)",
      info: "border-(--app-info-border) bg-(--app-info-surface) text-(--app-info-text)",
      danger:
        "border-(--app-danger-border) bg-(--app-danger-surface) text-(--app-danger-text)",
      warning:
        "border-(--app-warning-border) bg-(--app-warning-surface) text-(--app-warning-text)",
      success:
        "border-(--app-success-border) bg-(--app-success-surface) text-(--app-success-text)",
    },
  },
  defaultVariants: { status: "neutral" },
});

export type Status = NonNullable<VariantProps<typeof statusClass>["status"]>;

interface BadgeProps extends ComponentProps<"span"> {
  status?: Status;
}

export function Badge({ status, className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        statusClass({ status }),
        "inline-block rounded-full px-2 py-px text-xs font-medium",
        className,
      )}
      {...props}
    />
  );
}

interface MessageProps extends ComponentProps<"div"> {
  status: Status;
}

/** A boxed message beside what it's about. Give it a role that announces it. */
export function Message({ status, className, ...props }: MessageProps) {
  return (
    <div
      className={cn(
        statusClass({ status }),
        "rounded-(--ui-radius) px-3 py-2",
        className,
      )}
      {...props}
    />
  );
}
