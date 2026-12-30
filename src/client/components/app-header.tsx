import { useLocation } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { OrgSwitcher } from "./org-switcher.tsx";
import { AppLink } from "./ui/app-link.tsx";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuTrigger,
} from "./ui/menu.tsx";

const LINKS = [
  { to: "/", label: "Sınav yap", adminOnly: false },
  { to: "/results", label: "Sonuçlar", adminOnly: false },
  { to: "/exams", label: "Sınavlar", adminOnly: true },
  { to: "/questions", label: "Sorular", adminOnly: true },
  { to: "/classes", label: "Sınıflar", adminOnly: true },
  { to: "/members", label: "Üyeler", adminOnly: false },
] as const;

interface AppHeaderProps {
  organizations: { id: string; name: string }[];
  activeId: string | null;
  email: string;
  isAdmin: boolean;
  onSignOut: () => Promise<unknown>;
}

export function AppHeader({
  organizations,
  activeId,
  email,
  isAdmin,
  onSignOut,
}: AppHeaderProps) {
  const nav = useRef<HTMLElement>(null);
  const pathname = useLocation({ select: (location) => location.pathname });
  // On a phone the menu scrolls, and the current page may be out of view.
  useEffect(() => {
    const link = nav.current?.querySelector("[aria-current=page]");
    if (!nav.current || !link) return;
    // Not scrollIntoView, which would scroll the page too.
    const menu = nav.current.getBoundingClientRect();
    const { left, right } = link.getBoundingClientRect();
    const margin = 16;
    if (right > menu.right) {
      nav.current.scrollLeft += right - menu.right + margin;
    } else if (left < menu.left) {
      nav.current.scrollLeft += left - menu.left - margin;
    }
    // The admin links come later than the rest.
  }, [pathname, isAdmin]);

  return (
    <header className="border-b border-(--ui-border) bg-(--ui-background) print:hidden">
      <div className="flex flex-wrap items-center gap-x-3 px-4 pt-2 sm:px-6 lg:flex-nowrap lg:gap-x-8 lg:px-10 lg:pt-0">
        <AppLink to="/" variant="brand" className="shrink-0 text-base">
          Imtihan Manager
        </AppLink>
        <nav
          ref={nav}
          aria-label="Ana menü"
          className="order-last -mx-4 flex basis-[calc(100%+2rem)] gap-x-3 overflow-x-auto px-4 sm:gap-x-5 lg:order-none lg:mx-0 lg:basis-auto lg:gap-x-6 lg:px-0"
        >
          {LINKS.filter(({ adminOnly }) => isAdmin || !adminOnly).map(
            ({ to, label }) => (
              <AppLink
                key={to}
                to={to}
                activeOptions={{ exact: to === "/", includeSearch: false }}
                variant="nav"
              >
                {label}
              </AppLink>
            ),
          )}
        </nav>
        <div className="ms-auto flex min-w-0 flex-1 items-center justify-end gap-2 max-[24rem]:mt-2 max-[24rem]:basis-full sm:gap-3">
          <OrgSwitcher organizations={organizations} activeId={activeId} />
          <Menu onAction={onSignOut}>
            <MenuTrigger>Hesap</MenuTrigger>
            <MenuContent align="end">
              <MenuGroup>
                <MenuGroupLabel className="wrap-anywhere">
                  {email}
                </MenuGroupLabel>
                <MenuItem value="sign-out">Çıkış yap</MenuItem>
              </MenuGroup>
            </MenuContent>
          </Menu>
        </div>
      </div>
    </header>
  );
}
