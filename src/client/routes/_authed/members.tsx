import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { ErrorMessage } from "../../components/error-message.tsx";
import { SelectField, TextField } from "../../components/fields.tsx";
import { INVITE_ROLE_OPTIONS, roleLabel } from "../../lib/labels.ts";
import type { InviteRole } from "../../../shared/roles.ts";
import { authClient } from "../../lib/auth.ts";
import { useOrganization } from "../../lib/organization.ts";
import { membersQuery, unwrap } from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/members")({
  component: Members,
});

const inviteUrl = (id: string) => `${window.location.origin}/invite/${id}`;

function Members() {
  const { queryClient } = Route.useRouteContext();
  const organization = useOrganization();
  const members = useQuery(membersQuery(organization.id));
  const refresh = () =>
    queryClient.invalidateQueries(membersQuery(organization.id));

  const invite = useMutation({
    mutationFn: (input: { email: string; role: InviteRole }) =>
      unwrap(
        authClient.organization.inviteMember({
          ...input,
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

  const pending =
    members.data?.invitations.filter(
      (invitation) =>
        invitation.status === "pending" &&
        new Date(invitation.expiresAt) > new Date(),
    ) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{organization.name} üyeleri</h1>
      <ErrorMessage error={members.error} />
      {members.isPending && <p>Yükleniyor…</p>}
      <ul aria-label="Üyeler" className="divide-y divide-(--ui-border)">
        {members.data?.members.map((member) => (
          <li key={member.id} className="flex flex-wrap gap-2 py-3">
            <span className="grow">{member.user.name} · {member.user.email}</span>
            <span className="text-(--ui-muted-foreground)">{roleLabel(member.role)}</span>
          </li>
        ))}
      </ul>

      {organization.isAdmin && (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Davet et</h2>
          <form
            className="flex flex-wrap items-start gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              invite.mutate(
                {
                  email: String(data.get("email")),
                  role: data.get("role") as InviteRole,
                },
                { onSuccess: () => form.reset() },
              );
            }}
          >
            <div className="grow">
              <TextField
                label="Davet edilecek e-posta"
                name="email"
                type="email"
                autoComplete="off"
                required
              />
            </div>
            <SelectField
              label="Rol"
              name="role"
              items={INVITE_ROLE_OPTIONS}
              defaultValue="member"
            />
            <Button
              type="submit"
              data-variant="solid"
              data-agent-confirm="Formdaki kişiyi seçilen rolle kuruma davet eder"
              className="mt-6.5"
              disabled={invite.isPending}
              focusableWhenDisabled
            >
              Davet oluştur
            </Button>
          </form>
          <ErrorMessage error={invite.error ?? revoke.error} />
          <p className="text-(--ui-muted-foreground)">
            E-posta gönderilmez. Bağlantıyı kişiye siz iletin; 7 gün geçerlidir.
          </p>
          <ul aria-label="Bekleyen davetler" className="flex flex-col gap-4">
            {pending.map(({ id, email, role }) => (
              <li key={id} className="flex flex-wrap items-end gap-2">
                <div className="grow" data-agent-secret>
                  <TextField
                    label={`Davet bağlantısı: ${email} (${roleLabel(role)})`}
                    name={`invitation-${id}`}
                    value={inviteUrl(id)}
                    readOnly
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </div>
                <Button
                  onClick={() => navigator.clipboard.writeText(inviteUrl(id))}
                >
                  Kopyala<span className="sr-only"> {email} bağlantısı</span>
                </Button>
                <Button
                  data-agent-confirm={`${email} davetini geri alır`}
                  onClick={() => revoke.mutate(id)}
                >
                  Geri al<span className="sr-only"> {email} daveti</span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
