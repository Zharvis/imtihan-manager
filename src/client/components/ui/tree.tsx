import {
  Tree as Primitive,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel as LabelPrimitive,
} from "@ui-sdk/react/tree";
import { cn } from "./cn.ts";
import type { PartProps } from "./styles.ts";

export { TreeGroup, TreeItem, TreeItemIndicator };

interface TreeProps
  extends Omit<
    PartProps<typeof Primitive<"single">>,
    "mode" | "value" | "onValueChange"
  > {
  value: string;
  onValueChange: (value: string) => void;
}

/** A tree with one selected item. Only a branch's arrow opens and closes it. */
export function Tree({ className, onValueChange, ...props }: TreeProps) {
  return (
    <Primitive
      mode="single"
      activation="manual"
      expandOnPress={false}
      className={cn("max-w-none", className)}
      onValueChange={(value) => value !== null && onValueChange(value)}
      {...props}
    />
  );
}

export function TreeItemLabel({
  className,
  ...props
}: PartProps<typeof LabelPrimitive>) {
  return (
    <LabelPrimitive
      className={cn(
        "h-auto min-h-8 py-1 whitespace-normal transition-colors duration-150 ease-out data-selected:bg-(--ui-muted) data-selected:font-semibold",
        className,
      )}
      {...props}
    />
  );
}
