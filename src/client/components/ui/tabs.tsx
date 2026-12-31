import {
  Tabs as Primitive,
  TabsList as ListPrimitive,
  TabsPanel as PanelPrimitive,
  TabsTab as TabPrimitive,
} from "@ui-sdk/react/tabs";
import { cn } from "./cn.ts";
import type { PartProps } from "./styles.ts";

export { Primitive as Tabs };

/** Without space on top: what's inside starts right under the tabs' line. */
export function TabsPanel({
  className,
  ...props
}: PartProps<typeof PanelPrimitive>) {
  return <PanelPrimitive className={cn("pt-0", className)} {...props} />;
}

export function TabsList({
  className,
  ...props
}: PartProps<typeof ListPrimitive>) {
  return (
    <ListPrimitive
      className={cn("gap-x-4 overflow-x-auto overflow-y-hidden sm:gap-x-6", className)}
      {...props}
    />
  );
}

export function TabsTab({
  className,
  ...props
}: PartProps<typeof TabPrimitive>) {
  return (
    <TabPrimitive
      className={cn(
        "mb-0 h-11 shrink-0 px-0 whitespace-nowrap tabular-nums -outline-offset-2 transition-colors duration-150 ease-out aria-selected:border-b-(--ui-primary) aria-selected:font-semibold aria-selected:text-(--ui-foreground)",
        className,
      )}
      {...props}
    />
  );
}
