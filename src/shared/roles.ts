/** Better Auth stores several roles as one comma-separated string. */
export function isAdminRole(role: string) {
  return role.split(",").some((name) => name === "owner" || name === "admin");
}

export function isOwnerRole(role: string) {
  return role.split(",").includes("owner");
}

/** The roles an invitation can give. A member is an examiner. */
export const INVITE_ROLES = ["member", "admin"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];
