import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Navigate,
  Outlet,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { ErrorMessage } from "../components/error-message.tsx";
import { OrgSwitcher } from "../components/org-switcher.tsx";
import { authClient } from "../lib/auth.ts";
import {
  meQuery,
  organizationsQuery,
  sessionQuery,
  unwrap,
} from "../lib/queries.ts";
import { OrganizationContext } from "../lib/organization.ts";
import { AppLink } from "../components/app-link.tsx";

export const Route = createFileRoute("/_authed")({
  beforeLoad: async ({ context, location }) => {
    if (!(await context.queryClient.ensureQueryData(sessionQuery))) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
  },
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(organizationsQuery),
  component: AuthedLayout,
});

const navLink =
  "text-(--ui-muted-foreground) no-underline underline-offset-4 aria-[current=page]:text-(--ui-foreground) aria-[current=page]:underline";

const EXAMINER_LINKS = [
  { to: "/", label: "Sınav yap" },
  { to: "/results", label: "Sonuçlar" },
] as const;

const ADMIN_LINKS = [
  { to: "/exams", label: "Sınavlar" },
  { to: "/questions", label: "Sorular" },
  { to: "/categories", label: "Kategoriler" },
  { to: "/classes", label: "Sınıflar" },
] as const;

function AuthedLayout() {
  const router = useRouter();
  const { queryClient } = Route.useRouteContext();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const { data: organizations } = useSuspenseQuery(organizationsQuery);
  const signOut = useMutation({
    mutationFn: () => unwrap(authClient.signOut()),
    onSuccess: async () => {
      queryClient.clear();
      await router.navigate({ to: "/login" });
    },
  });

  // Undefined when the user has been removed from their active organization.
  const active = organizations.find(
    ({ id }) => id === session?.session.activeOrganizationId,
  );
  const me = useQuery({
    ...meQuery(active?.id ?? ""),
    enabled: active !== undefined,
  });

  if (!session) return <Navigate to="/login" />;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-4">
        <OrgSwitcher
          organizations={organizations}
          activeId={active?.id ?? null}
        />
        <nav
          aria-label="Ana menü"
          className="flex grow flex-wrap gap-x-4 gap-y-2"
        >
          {[...EXAMINER_LINKS, ...(me.data?.isAdmin ? ADMIN_LINKS : [])].map(
            ({ to, label }) => (
              <AppLink
                key={to}
                to={to}
                activeOptions={{ exact: to === "/", includeSearch: false }}
                className={navLink}
              >
                {label}
              </AppLink>
            ),
          )}
          <AppLink to="/members" className={navLink}>
            Üyeler
          </AppLink>
        </nav>
        <span className="text-(--ui-muted-foreground)">
          {session.user.email}
        </span>
        <Button
          disabled={signOut.isPending}
          focusableWhenDisabled
          onClick={() => signOut.mutate()}
        >
          Çıkış yap
        </Button>
        <ErrorMessage error={signOut.error} />
      </header>
      <main>
        {active ? (
          <>
            <ErrorMessage error={me.error} />
            {me.isPending && <p>Yükleniyor…</p>}
            {me.data && (
              <OrganizationContext
                key={active.id}
                value={{ id: active.id, name: active.name, ...me.data }}
              >
                <Outlet />
              </OrganizationContext>
            )}
          </>
        ) : (
          <p>
            {organizations.length > 0
              ? "Devam etmek için bir kurum seçin."
              : "Henüz bir kuruma üye değilsiniz. Yöneticinizden davet bağlantısı isteyin."}
          </p>
        )}
      </main>
    </div>
  );
}
