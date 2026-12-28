import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { authClient } from "../lib/auth.ts";
import { sessionQuery, unwrap } from "../lib/queries.ts";
import { ErrorMessage } from "./error-message.tsx";

interface OrgSwitcherProps {
  organizations: { id: string; name: string }[];
  activeId: string | null;
}

export function OrgSwitcher({ organizations, activeId }: OrgSwitcherProps) {
  const queryClient = useQueryClient();
  const switchOrg = useMutation({
    mutationFn: (organizationId: string) =>
      unwrap(authClient.organization.setActive({ organizationId })),
    onSettled: () => queryClient.invalidateQueries(sessionQuery),
  });

  return (
    <div>
      <Select
        items={organizations.map(({ id, name }) => ({ value: id, label: name }))}
        value={activeId}
        placeholder="Choose an organization"
        disabled={switchOrg.isPending}
        onValueChange={(id) => {
          if (id && id !== activeId) switchOrg.mutate(id);
        }}
      >
        <SelectTrigger aria-label="Organization">
          <SelectValue />
        </SelectTrigger>
        <SelectContent />
      </Select>
      <ErrorMessage error={switchOrg.error} />
    </div>
  );
}
