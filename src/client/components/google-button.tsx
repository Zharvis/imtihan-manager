import { useMutation, useQuery } from "@tanstack/react-query";
import { INVITATION_STATE_KEY } from "../../shared/invitation.ts";
import { authClient } from "../lib/auth.ts";
import { signInMethodsQuery, unwrap } from "../lib/queries.ts";
import { ErrorMessage } from "./error-message.tsx";
import { Button } from "./ui/button.tsx";

interface GoogleButtonProps {
  /** Where to go once signed in. */
  callbackURL: string;
  /** Where to go if it fails, with the code in `error`. */
  errorCallbackURL: string;
  /** Lets a new person sign up with this invitation. */
  invitationId?: string;
}

/** Leaves for Google. Shows nothing where Google sign-in isn't set up. */
export function GoogleButton({
  callbackURL,
  errorCallbackURL,
  invitationId,
}: GoogleButtonProps) {
  const methods = useQuery(signInMethodsQuery);
  const signIn = useMutation({
    mutationFn: () =>
      unwrap(
        authClient.signIn.social({
          provider: "google",
          callbackURL,
          errorCallbackURL,
          additionalData: invitationId
            ? { [INVITATION_STATE_KEY]: invitationId }
            : undefined,
        }),
      ),
  });

  if (!methods.data?.google) return null;
  return (
    <div className="flex flex-col gap-4">
      <Button disabled={signIn.isPending} onClick={() => signIn.mutate()}>
        Google ile devam et
      </Button>
      <ErrorMessage error={signIn.error} />
    </div>
  );
}
