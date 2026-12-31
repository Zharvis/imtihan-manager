import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ErrorMessage } from "../../components/error-message.tsx";
import { Muted, PageHeader } from "../../components/page.tsx";
import { ThemePicker } from "../../components/theme-picker.tsx";
import { Button } from "../../components/ui/button.tsx";
import { List, ListRow } from "../../components/ui/list.tsx";
import { authClient } from "../../lib/auth.ts";
import { authErrorFromSearch, authErrorSearch } from "../../lib/auth-error.ts";
import { accountsQuery, signInMethodsQuery, unwrap } from "../../lib/queries.ts";

/** The user's own settings. Also shown to someone who is in no organization. */
export const Route = createFileRoute("/_authed/settings")({
  validateSearch: authErrorSearch,
  component: Settings,
});

function Setting({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <ListRow>
      <div className="grow basis-60">
        <h2 className="font-medium">{title}</h2>
        <Muted>{description}</Muted>
      </div>
      {children}
    </ListRow>
  );
}

/** Lets the user add Google to an account that has a password. */
function GoogleSetting() {
  const accounts = useQuery(accountsQuery);
  const link = useMutation({
    mutationFn: () =>
      unwrap(
        authClient.linkSocial({
          provider: "google",
          callbackURL: "/settings",
          errorCallbackURL: "/settings",
        }),
      ),
  });
  const linked = accounts.data?.some(
    ({ providerId }) => providerId === "google",
  );

  return (
    <Setting
      title="Google ile giriş"
      description="Aynı e-posta adresini kullanan Google hesabınızla giriş yapın."
    >
      <ErrorMessage error={accounts.error ?? link.error} />
      {linked && <Muted>Google bağlı</Muted>}
      {accounts.data && !linked && (
        <Button
          data-agent-confirm="Google hesabınızla bu hesaba girilmesine izin verir"
          disabled={link.isPending}
          onClick={() => link.mutate()}
        >
          Google hesabını bağla
        </Button>
      )}
    </Setting>
  );
}

function Settings() {
  const search = Route.useSearch();
  const methods = useQuery(signInMethodsQuery);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Ayarlar" />
      <ErrorMessage error={authErrorFromSearch(search.error) ?? methods.error} />
      <List label="Ayarlar">
        <Setting title="Tema" description="Bu tarayıcı için hatırlanır.">
          <ThemePicker />
        </Setting>
        {methods.data?.google && <GoogleSetting />}
      </List>
    </div>
  );
}
