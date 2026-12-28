import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useOrganization } from "../../lib/organization.ts";

export const Route = createFileRoute("/_authed/_admin")({
  component: AdminLayout,
});

function AdminLayout() {
  const { isAdmin } = useOrganization();
  return isAdmin ? <Outlet /> : <p>Bu sayfa yalnızca yöneticilere açık.</p>;
}
