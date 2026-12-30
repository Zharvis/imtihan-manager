import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { INVITATION_HEADER } from "../../shared/invitation.ts";
import { AuthCard } from "../components/auth-card.tsx";
import { ErrorMessage } from "../components/error-message.tsx";
import { PasswordField, TextField } from "../components/fields.tsx";
import { GoogleButton } from "../components/google-button.tsx";
import { Button } from "../components/ui/button.tsx";
import { authClient } from "../lib/auth.ts";
import { authErrorFromSearch, authErrorSearch } from "../lib/auth-error.ts";
import { sessionQuery, unwrap } from "../lib/queries.ts";
import { AppLink } from "../components/ui/app-link.tsx";

export const Route = createFileRoute("/invite/$invitationId")({
  validateSearch: authErrorSearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(sessionQuery),
  component: Invite,
});

function Invite() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  return (
    <AuthCard title="Kurumunuza katılın">
      {session ? <AcceptInvite email={session.user.email} /> : <SignUp />}
    </AuthCard>
  );
}

function useAcceptInvite() {
  const { invitationId } = Route.useParams();
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  return async () => {
    await unwrap(authClient.organization.acceptInvitation({ invitationId }));
    queryClient.clear();
    await router.navigate({ to: "/" });
  };
}

function AcceptInvite({ email }: { email: string }) {
  const accept = useMutation({ mutationFn: useAcceptInvite() });
  return (
    <div className="flex flex-col gap-4">
      <p>{email} olarak giriş yaptınız.</p>
      <ErrorMessage error={accept.error} />
      <Button
        variant="solid"
        disabled={accept.isPending}
        onClick={() => accept.mutate()}
      >
        Daveti kabul et
      </Button>
    </div>
  );
}

function SignUp() {
  const { invitationId } = Route.useParams();
  const search = Route.useSearch();
  const { queryClient } = Route.useRouteContext();
  const acceptInvite = useAcceptInvite();
  const signUp = useMutation({
    mutationFn: async (body: {
      name: string;
      email: string;
      password: string;
    }) => {
      await unwrap(
        authClient.signUp.email(body, {
          headers: { [INVITATION_HEADER]: invitationId },
        }),
      );
      try {
        await acceptInvite();
      } catch (error) {
        // The account exists now, so offer to accept again instead.
        await queryClient.invalidateQueries(sessionQuery);
        throw error;
      }
    },
  });

  return (
    <>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          signUp.mutate({
            name: String(data.get("name")),
            email: String(data.get("email")),
            password: String(data.get("password")),
          });
        }}
      >
        <TextField label="Ad soyad" name="name" autoComplete="name" required />
        <TextField
          label="E-posta"
          name="email"
          type="email"
          autoComplete="username"
          required
        />
        <PasswordField autoComplete="new-password" />
        <ErrorMessage
          error={signUp.error ?? authErrorFromSearch(search.error)}
        />
        <Button
          type="submit"
          variant="solid"
          disabled={signUp.isPending}
        >
          Hesap oluştur
        </Button>
      </form>
      <GoogleButton
        callbackURL={`/invite/${invitationId}`}
        errorCallbackURL={`/invite/${invitationId}`}
        invitationId={invitationId}
      />
      <p>
        Hesabınız var mı?{" "}
        <AppLink
          to="/login"
          search={{ redirect: `/invite/${invitationId}` }}
        >
          Giriş yap
        </AppLink>
      </p>
    </>
  );
}
