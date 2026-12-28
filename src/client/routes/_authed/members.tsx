import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { ErrorMessage } from "../../components/error-message.tsx";
import { TextField } from "../../components/text-field.tsx";
import { authClient } from "../../lib/auth.ts";
import { useOrganization } from "../../lib/organization.ts";
import { membersQuery, sessionQuery, unwrap } from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/members")({
  component: Members,
});

const inviteUrl = (id: string) => `${window.location.origin}/invite/${id}`;

function Members() {
  const { queryClient } = Route.useRouteContext();
  const organization = useOrganization();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const members = useQuery(membersQuery(organization.id));
  const refresh = () =>
    queryClient.invalidateQueries(membersQuery(organization.id));

  const invite = useMutation({
    mutationFn: (email: string) =>
      unwrap(
        authClient.organization.inviteMember({
          email,
          role: "member",
          organizationId: organization.id,
        }),
      ),
    onSuccess: refresh,
  });
  const revoke = useMutation({
    mutationFn: (invitationId: string) =>
      unwrap(authClient.organization.cancelInvitation({ invitationId })),
    onSuccess: refresh,
  });

  const role = members.data?.members.find(
    (member) => member.userId === session?.user.id,
  )?.role;
  // Only hides controls. Better Auth enforces the permission on the server.
  const canInvite = role === "owner" || role === "admin";
  const pending =
    members.data?.invitations.filter(
      (invitation) =>
        invitation.status === "pending" &&
        new Date(invitation.expiresAt) > new Date(),
    ) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{organization.name} members</h1>
      <ErrorMessage error={members.error} />
      {members.isPending && <p>Loading members…</p>}
      <ul aria-label="Members" className="divide-y divide-(--ui-border)">
        {members.data?.members.map((member) => (
          <li key={member.id} className="flex flex-wrap gap-2 py-3">
            <span className="grow">{member.user.email}</span>
            <span className="text-(--ui-muted-foreground)">{member.role}</span>
          </li>
        ))}
      </ul>

      {canInvite && (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Invite someone</h2>
          <form
            className="flex items-start gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              invite.mutate(String(new FormData(form).get("email")), {
                onSuccess: () => form.reset(),
              });
            }}
          >
            <div className="grow">
              <TextField
                label="Email to invite"
                name="email"
                type="email"
                autoComplete="off"
                required
              />
            </div>
            <Button
              type="submit"
              data-variant="solid"
              className="mt-6.5"
              disabled={invite.isPending}
              focusableWhenDisabled
            >
              Create invitation
            </Button>
          </form>
          <ErrorMessage error={invite.error ?? revoke.error} />
          <p className="text-(--ui-muted-foreground)">
            No email is sent. Send each person their link yourself; it works for
            7 days.
          </p>
          <ul aria-label="Pending invitations" className="flex flex-col gap-4">
            {pending.map(({ id, email }) => (
              <li key={id} className="flex flex-wrap items-end gap-2">
                <div className="grow">
                  <TextField
                    label={`Invitation link for ${email}`}
                    name={`invitation-${id}`}
                    value={inviteUrl(id)}
                    readOnly
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </div>
                <Button
                  onClick={() => navigator.clipboard.writeText(inviteUrl(id))}
                >
                  Copy<span className="sr-only"> link for {email}</span>
                </Button>
                <Button
                  data-agent-confirm={`Revokes the invitation for ${email}`}
                  onClick={() => revoke.mutate(id)}
                >
                  Revoke<span className="sr-only"> invitation for {email}</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
