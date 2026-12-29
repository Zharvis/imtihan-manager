import { useMutation } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AuthCard } from "../components/auth-card.tsx";
import { ErrorMessage } from "../components/error-message.tsx";
import { PasswordField } from "../components/fields.tsx";
import { AppLink } from "../components/ui/app-link.tsx";
import { Button } from "../components/ui/button.tsx";
import { authClient } from "../lib/auth.ts";
import { unwrap } from "../lib/queries.ts";

export const Route = createFileRoute("/reset-password/$token")({
  component: ResetPassword,
});

function ResetPassword() {
  const { token } = Route.useParams();
  const { queryClient } = Route.useRouteContext();
  const reset = useMutation({
    mutationFn: (newPassword: string) =>
      unwrap(authClient.resetPassword({ newPassword, token })),
    // The reset ends the user's sessions, maybe this browser's too.
    onSuccess: () => queryClient.clear(),
  });

  if (reset.isSuccess) {
    return (
      <AuthCard title="Parolanız değişti">
        <p role="status">Artık yeni parolanızla giriş yapabilirsiniz.</p>
        <AppLink to="/login">Giriş yap</AppLink>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Yeni parola belirleyin">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          reset.mutate(String(data.get("password")));
        }}
      >
        <PasswordField autoComplete="new-password" />
        <ErrorMessage error={reset.error} />
        <Button type="submit" variant="solid" disabled={reset.isPending}>
          Parolayı kaydet
        </Button>
      </form>
    </AuthCard>
  );
}
