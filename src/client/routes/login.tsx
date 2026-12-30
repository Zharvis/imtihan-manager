import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { AuthCard } from "../components/auth-card.tsx";
import { ErrorMessage } from "../components/error-message.tsx";
import { PasswordField, TextField } from "../components/fields.tsx";
import { GoogleButton } from "../components/google-button.tsx";
import { Button } from "../components/ui/button.tsx";
import { Muted } from "../components/page.tsx";
import { authClient } from "../lib/auth.ts";
import { authErrorFromSearch, authErrorSearch } from "../lib/auth-error.ts";
import { sessionQuery, unwrap } from "../lib/queries.ts";

export const Route = createFileRoute("/login")({
  validateSearch: authErrorSearch.extend({
    // Same-site paths only, so a crafted link can't redirect elsewhere.
    redirect: z
      .string()
      .regex(/^\/(?![/\\])/)
      .optional()
      .catch(undefined),
  }),
  beforeLoad: async ({ context, search }) => {
    if (await context.queryClient.ensureQueryData(sessionQuery)) {
      throw redirect({ href: search.redirect ?? "/" });
    }
  },
  component: Login,
});

function Login() {
  const router = useRouter();
  const search = Route.useSearch();
  const { queryClient } = Route.useRouteContext();
  const signIn = useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      unwrap(authClient.signIn.email(body)),
    onSuccess: async () => {
      queryClient.clear();
      await router.navigate({ href: search.redirect ?? "/" });
    },
  });

  return (
    <AuthCard title="Giriş yap">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          signIn.mutate({
            email: String(data.get("email")),
            password: String(data.get("password")),
          });
        }}
      >
        <TextField
          label="E-posta"
          name="email"
          type="email"
          autoComplete="username"
          required
        />
        <PasswordField autoComplete="current-password" />
        <ErrorMessage
          error={signIn.error ?? authErrorFromSearch(search.error)}
        />
        <Button
          type="submit"
          variant="solid"
          disabled={signIn.isPending}
        >
          Giriş yap
        </Button>
      </form>
      <GoogleButton
        callbackURL={search.redirect ?? "/"}
        errorCallbackURL={
          search.redirect
            ? `/login?${new URLSearchParams({ redirect: search.redirect })}`
            : "/login"
        }
      />
      <Muted>
        Hesabınız yok mu? Kurum yöneticinizden davet bağlantısı isteyin.
      </Muted>
      <Muted>
        Parolanızı mı unuttunuz? Yöneticinizden parola sıfırlama bağlantısı
        isteyin.
      </Muted>
    </AuthCard>
  );
}
