import {
  Menu,
  MenuContent as ContentPrimitive,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuTrigger as TriggerPrimitive,
} from "@ui-sdk/react/menu";
import { cn } from "./cn.ts";
import { ChevronDownIcon } from "./icons.tsx";
import { buttonClass, popupMotion, type PartProps } from "./styles.ts";

export { Menu, MenuGroup, MenuGroupLabel, MenuItem };

export function MenuTrigger({
  className,
  children,
  ...props
}: Omit<PartProps<typeof TriggerPrimitive>, "children"> & {
  children: string;
}) {
  return (
    <TriggerPrimitive
      className={cn(buttonClass(), "gap-2", className)}
      {...props}
    >
      {children}
      <ChevronDownIcon />
    </TriggerPrimitive>
  );
}

export function MenuContent({
  className,
  ...props
}: PartProps<typeof ContentPrimitive>) {
  return (
    <ContentPrimitive
      className={cn(popupMotion, "origin-(--transform-origin)", className)}
      {...props}
    />
  );
}
