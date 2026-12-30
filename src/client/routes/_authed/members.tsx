import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { ConfirmButton } from "../../components/confirm-button.tsx";
import { ErrorMessage } from "../../components/error-message.tsx";
import { SelectField, TextField } from "../../components/fields.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Muted, PageHeader, SectionTitle } from "../../components/page.tsx";
import { List, ListRow } from "../../components/ui/list.tsx";
import { INVITE_ROLE_OPTIONS, roleLabel } from "../../lib/labels.ts";
import {
  isAdminRole,
  isOwnerRole,
  type InviteRole,
} from "../../../shared/roles.ts";
import { api, request } from "../../lib/api.ts";
import { authClient } from "../../lib/auth.ts";
import { authErrorFromSearch, authErrorSearch } from "../../lib/auth-error.ts";
import { useOrganization } from "../../lib/organization.ts";
import {
  accountsQuery,
  membersQuery,
  signInMethodsQuery,
  unwrap,
} from "../../lib/queries.ts";

export const Route = createFileRoute("/_authed/members")({
  validateSearch: authErrorSearch,
  component: Members,
});

const inviteUrl = (id: string) => `${window.location.origin}/invite/${id}`;
const resetUrl = (token: string) =>
  `${window.location.origin}/reset-password/${token}`;

/** Lets the signed-in user add Google to an account that has a password. */
function GoogleLink() {
  const methods = useQuery(signInMethodsQuery);
  const enabled = methods.data?.google === true;
  const accounts = useQuery({ ...accountsQuery, enabled });
  const link = useMutation({
    mutationFn: () =>
      unwrap(
        authClient.linkSocial({
          provider: "google",
          callbackURL: "/members",
          errorCallbackURL: "/members",
        }),
      ),
  });

  if (!enabled) return null;
  if (accounts.data?.some(({ providerId }) => providerId === "google")) {
    return <Muted>Google bağlı</Muted>;
  }
  return (
    <>
      <ErrorMessage error={accounts.error ?? link.error} />
      {accounts.data && (
        <Button
          data-agent-confirm="Google hesabınızla bu hesaba girilmesine izin verir"
          disabled={link.isPending}
          onClick={() => link.mutate()}
        >
          Google hesabını bağla
        </Button>
      )}
    </>
  );
}

function Members() {
  const { queryClient } = Route.useRouteContext();
  const organization = useOrganization();
  const search = Route.useSearch();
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

  const changeRole = useMutation({
    mutationFn: (input: { memberId: string; role: InviteRole }) =>
      unwrap(
        authClient.organization.updateMemberRole({
          ...input,
          organizationId: organization.id,
        }),
      ),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (memberId: string) =>
      unwrap(
        authClient.organization.removeMember({
          memberIdOrEmail: memberId,
          organizationId: organization.id,
        }),
      ),
    onSettled: refresh,
  });

  const resetPassword = useMutation({
    mutationFn: ({ memberId }: { memberId: string; email: string }) =>
      request(
        parseResponse(
          api.members[":id"]["password-reset"].$post({
            param: { id: memberId },
          }),
        ),
      ),
  });

  const pending =
    members.data?.invitations.filter(
      (invitation) =>
        invitation.status === "pending" &&
        new Date(invitation.expiresAt) > new Date(),
    ) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={`${organization.name} üyeleri`} />
      <ErrorMessage
        error={
          members.error ??
          authErrorFromSearch(search.error) ??
          changeRole.error ??
          remove.error ??
          resetPassword.error
        }
      />
      {resetPassword.data && (
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end gap-2">
            <div className="grow" data-agent-secret>
              <TextField
                label={`Parola sıfırlama bağlantısı: ${resetPassword.variables.email}`}
                name="password-reset"
                value={resetUrl(resetPassword.data.token)}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
            </div>
            <Button
              onClick={() =>
                navigator.clipboard.writeText(
                  resetUrl(resetPassword.data.token),
                )
              }
            >
              Sıfırlama bağlantısını kopyala
            </Button>
          </div>
          <Muted>
            Bağlantıyı yalnızca bu kişiye iletin. Bir kez kullanılabilir, 24 saat
            geçerlidir ve bu sayfadan ayrılınca yeniden gösterilmez.
          </Muted>
        </section>
      )}
      {members.isPending && <p>Yükleniyor…</p>}
      {members.data && (
        <List label="Üyeler">
          {members.data.members.map(({ id, user, userId, role }) => {
            const isAdmin = isAdminRole(role);
            const canManage =
              organization.isAdmin &&
              userId !== organization.userId &&
              !isOwnerRole(role);
            return (
              <ListRow key={id}>
                <span className="grow wrap-anywhere">
                  {user.name} <Muted>{user.email}</Muted>
                </span>
                <Muted>{roleLabel(role)}</Muted>
                {userId === organization.userId && <GoogleLink />}
                {canManage && (
                  <>
                    <ConfirmButton
                      destructive={false}
                      title="Rol değiştirilsin mi?"
                      description={
                        isAdmin
                          ? `${user.name} (${user.email}) sınav görevlisi olur: yalnızca sınav yapar ve kendi yaptığı sınavları görür.`
                          : `${user.name} (${user.email}) yönetici olur: her şeyi yönetir ve bütün sonuçları görür.`
                      }
                      confirmLabel="Evet, değiştir"
                      disabled={changeRole.isPending}
                      onConfirm={() =>
                        changeRole.mutate({
                          memberId: id,
                          role: isAdmin ? "member" : "admin",
                        })
                      }
                    >
                      {isAdmin ? "Görevli yap" : "Yönetici yap"}
                      <span className="sr-only"> {user.email}</span>
                    </ConfirmButton>
                    <ConfirmButton
                      destructive={false}
                      title="Parola sıfırlansın mı?"
                      description={`${user.name} (${user.email}) için tek kullanımlık bir bağlantı oluşturulur. Bağlantıyı açan kişi yeni parolayı belirler ve hesaba girebilir. Önceki sıfırlama bağlantısı geçersiz olur.`}
                      confirmLabel="Evet, bağlantı oluştur"
                      disabled={resetPassword.isPending}
                      onConfirm={() =>
                        resetPassword.mutate({ memberId: id, email: user.email })
                      }
                    >
                      Parola sıfırla<span className="sr-only"> {user.email}</span>
                    </ConfirmButton>
                    <ConfirmButton
                      title="Üye çıkarılsın mı?"
                      description={`${user.name} (${user.email}) bu kuruma artık erişemez. Yaptığı sınavlar silinmez; yarım kalanları bir yönetici devralabilir.`}
                      confirmLabel="Evet, çıkar"
                      disabled={remove.isPending}
                      onConfirm={() => remove.mutate(id)}
                    >
                      Çıkar<span className="sr-only"> {user.email}</span>
                    </ConfirmButton>
                  </>
                )}
              </ListRow>
            );
          })}
        </List>
      )}

      {organization.isAdmin && (
        <section className="flex flex-col gap-4">
          <SectionTitle>Davet et</SectionTitle>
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
              variant="solid"
              data-agent-confirm="Formdaki kişiyi seçilen rolle kuruma davet eder"
              className="mt-6.5"
              disabled={invite.isPending}
            >
              Davet oluştur
            </Button>
          </form>
          <ErrorMessage error={invite.error ?? revoke.error} />
          <Muted>
            E-posta gönderilmez. Bağlantıyı kişiye siz iletin; 7 gün geçerlidir.
          </Muted>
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
