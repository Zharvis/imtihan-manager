import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  Navigate,
  Outlet,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { ErrorMessage } from "../components/error-message.tsx";
import { OrgSwitcher } from "../components/org-switcher.tsx";
import { authClient } from "../lib/auth.ts";
import { organizationsQuery, sessionQuery, unwrap } from "../lib/queries.ts";
import { OrganizationContext } from "../lib/organization.ts";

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

  if (!session) return <Navigate to="/login" />;

  // Undefined when the user has been removed from their active organization.
  const active = organizations.find(
    ({ id }) => id === session.session.activeOrganizationId,
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-4">
        <OrgSwitcher
          organizations={organizations}
          activeId={active?.id ?? null}
        />
        <nav className="flex grow gap-4">
          <Link to="/" activeOptions={{ exact: true, includeSearch: false }} className={navLink}>
            Items
          </Link>
          <Link to="/members" className={navLink}>
            Members
          </Link>
        </nav>
        <span className="text-(--ui-muted-foreground)">
          {session.user.email}
        </span>
        <Button
          disabled={signOut.isPending}
          focusableWhenDisabled
          onClick={() => signOut.mutate()}
        >
          Sign out
        </Button>
        <ErrorMessage error={signOut.error} />
      </header>
      <main>
        {active ? (
          <OrganizationContext value={active}>
            <Outlet />
          </OrganizationContext>
        ) : (
          <p>
            {organizations.length > 0
              ? "Choose an organization to continue."
              : "You don't belong to an organization yet. Ask an owner for an invitation link."}
          </p>
        )}
      </main>
    </div>
  );
}
