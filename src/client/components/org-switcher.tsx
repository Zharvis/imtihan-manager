import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { authClient } from "../lib/auth.ts";
import { sessionQuery, unwrap } from "../lib/queries.ts";
import { ErrorMessage } from "./error-message.tsx";
import { Select, SelectContent, SelectTrigger } from "./ui/select.tsx";

interface OrgSwitcherProps {
  organizations: { id: string; name: string }[];
  activeId: string | null;
}

export function OrgSwitcher({ organizations, activeId }: OrgSwitcherProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const switchOrg = useMutation({
    mutationFn: (organizationId: string) =>
      unwrap(authClient.organization.setActive({ organizationId })),
    // The open page may show a row of the organization being left.
    onSuccess: () => navigate({ to: "/" }),
    onSettled: () => queryClient.invalidateQueries(sessionQuery),
  });

  return (
    <div className="min-w-0 max-[24rem]:grow">
      <Select
        items={organizations.map(({ id, name }) => ({ value: id, label: name }))}
        value={activeId}
        placeholder="Kurum seçin"
        disabled={switchOrg.isPending}
        onValueChange={(id) => {
          if (id && id !== activeId) switchOrg.mutate(id);
        }}
      >
        <SelectTrigger aria-label="Kurum" className="w-full min-w-0 sm:min-w-48 sm:max-w-72" />
        <SelectContent />
      </Select>
      <ErrorMessage error={switchOrg.error} />
    </div>
  );
}
