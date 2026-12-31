import { createLink, type LinkComponent } from "@tanstack/react-router";
import {
  Menu,
  MenuContent as ContentPrimitive,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
  MenuTrigger as TriggerPrimitive,
} from "@ui-sdk/react/menu";
import type { ComponentProps } from "react";
import { cn } from "./cn.ts";
import {
  buttonClass,
  popupMotion,
  type ButtonSize,
  type ButtonVariant,
  type PartProps,
} from "./styles.ts";

export {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
};

/** A button that opens a menu. */
export function MenuTrigger({
  variant,
  size,
  className,
  ...props
}: PartProps<typeof TriggerPrimitive> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <TriggerPrimitive
      className={cn(buttonClass({ variant, size }), className)}
      {...props}
    />
  );
}

/** A round button with someone's initials, in place of a picture. */
export function AvatarMenuTrigger({
  initials,
  className,
  ...props
}: Omit<PartProps<typeof TriggerPrimitive>, "children"> & {
  initials: string;
  "aria-label": string;
}) {
  return (
    <TriggerPrimitive
      className={cn(
        buttonClass(),
        "size-9 rounded-full border-transparent bg-(--app-avatar-surface) p-0 font-semibold whitespace-nowrap text-(--app-avatar-text) hover:border-transparent hover:bg-(--app-avatar-hover) data-open:bg-(--app-avatar-hover) pointer-coarse:size-11",
        className,
      )}
      {...props}
    >
      <span aria-hidden="true">{initials}</span>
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

function LinkItem(props: ComponentProps<"a">) {
  return (
    <MenuItem
      className="no-underline aria-[current=page]:font-semibold"
      render={<a {...props} />}
    />
  );
}

const RouterMenuLink = createLink(LinkItem);

/** A menu item that opens a page of the app. */
export const MenuLink: LinkComponent<typeof LinkItem> = (props) => (
  <RouterMenuLink {...props} />
);
