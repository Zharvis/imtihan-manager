import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Navigate,
  Outlet,
  redirect,
  useChildMatches,
  useRouter,
} from "@tanstack/react-router";
import { AppHeader } from "../components/app-header.tsx";
import { ErrorMessage } from "../components/error-message.tsx";
import { Muted } from "../components/page.tsx";
import { LegalLinks } from "../components/legal-page.tsx";
import { authClient } from "../lib/auth.ts";
import {
  meQuery,
  organizationsQuery,
  sessionQuery,
  unwrap,
} from "../lib/queries.ts";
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

function AuthedLayout() {
  const router = useRouter();
  // From the matches, as the Outlet is. The location changes later than the page.
  const inSettings = useChildMatches({
    select: (matches) =>
      matches.some(({ routeId }) => routeId === "/_authed/settings"),
  });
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
    <div className="flex min-h-svh flex-col">
      <AppHeader
        organizations={organizations}
        activeId={active?.id ?? null}
        user={session.user}
        isAdmin={me.data?.isAdmin ?? false}
        onSignOut={() => signOut.mutateAsync()}
      />
      {/* A page asks for more room with data-wide or data-widest. */}
      <main className="mx-auto w-full max-w-4xl grow p-4 has-data-wide:max-w-5xl has-data-widest:max-w-6xl sm:p-6 lg:py-8">
        <ErrorMessage error={signOut.error} />
        {inSettings ? (
          // The user's own, whatever the organization.
          <Outlet />
        ) : active ? (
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
      <footer className="flex flex-wrap items-center justify-center gap-4 p-4 text-xs sm:p-6 print:hidden">
        <Muted>Sürüm {import.meta.env.VITE_APP_VERSION}</Muted>
        <LegalLinks />
      </footer>
    </div>
  );
}
