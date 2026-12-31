import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ErrorMessage } from "../../components/error-message.tsx";
import { TextField } from "../../components/fields.tsx";
import { Muted, PageHeader } from "../../components/page.tsx";
import { ThemePicker } from "../../components/theme-picker.tsx";
import { Button } from "../../components/ui/button.tsx";
import { List, ListRow } from "../../components/ui/list.tsx";
import { authClient } from "../../lib/auth.ts";
import { authErrorFromSearch, authErrorSearch } from "../../lib/auth-error.ts";
import {
  accountsQuery,
  sessionQuery,
  signInMethodsQuery,
  unwrap,
} from "../../lib/queries.ts";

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

function NameSetting() {
  const queryClient = useQueryClient();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const save = useMutation({
    mutationFn: (name: string) => unwrap(authClient.updateUser({ name })),
    // Members and results show the name too.
    onSuccess: () => queryClient.invalidateQueries(),
  });
  if (!session) return null;
  const { name, email } = session.user;

  return (
    <ListRow>
      <form
        className="flex grow flex-wrap items-start gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          save.mutate(String(data.get("name")).trim());
        }}
      >
        <div className="w-full sm:w-96">
          <TextField
            label="Ad soyad"
            description="Üyelerde ve yaptığınız bütün sınavların sonuçlarında bu ad görünür."
            name="name"
            autoComplete="name"
            // An owner added by the server command is named after their email.
            defaultValue={name === email ? "" : name}
            required
            pattern=".*\S.*"
            maxLength={100}
            onInput={() => save.reset()}
          />
        </div>
        <Button type="submit" className="sm:mt-6.5" disabled={save.isPending}>
          Kaydet
        </Button>
        <Muted role="status" className="mt-1.5 sm:mt-8">
          {save.isSuccess && "Kaydedildi"}
        </Muted>
      </form>
      <ErrorMessage error={save.error} />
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
      <List label="Ayarlar" surface>
        <NameSetting />
        <Setting title="Tema" description="Bu tarayıcı için hatırlanır.">
          <ThemePicker />
        </Setting>
        {methods.data?.google && <GoogleSetting />}
      </List>
    </div>
  );
}
