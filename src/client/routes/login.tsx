import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { z } from "zod";
import { AuthCard } from "../components/auth-card.tsx";
import { ErrorMessage } from "../components/error-message.tsx";
import { PasswordField, TextField } from "../components/text-field.tsx";
import { authClient } from "../lib/auth.ts";
import { sessionQuery, unwrap } from "../lib/queries.ts";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({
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
    <AuthCard title="Sign in">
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
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          required
        />
        <PasswordField autoComplete="current-password" />
        <ErrorMessage error={signIn.error} />
        <Button
          type="submit"
          data-variant="solid"
          disabled={signIn.isPending}
          focusableWhenDisabled
        >
          Sign in
        </Button>
      </form>
      <p className="text-(--ui-muted-foreground)">
        New here? Ask an organization owner for an invitation link.
      </p>
    </AuthCard>
  );
}
