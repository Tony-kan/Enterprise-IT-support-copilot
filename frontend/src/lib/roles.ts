/**
 * Product roles (PROJECT_OVERVIEW.md §5), as the backend reports them. The
 * backend enforces access; the frontend uses roles only to decide what to show.
 */
export const ROLES = ["employee", "it_technician", "it_administrator", "org_administrator"] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  employee: "Employee",
  it_technician: "IT technician",
  it_administrator: "IT administrator",
  org_administrator: "Organization administrator",
};

/** Most specific first: the label shown under a person's name. */
const ROLE_PRECEDENCE: Role[] = ["org_administrator", "it_administrator", "it_technician", "employee"];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/** The label for the most specific role held, or null when none is held. */
export function primaryRoleLabel(roles: readonly Role[]): string | null {
  const role = ROLE_PRECEDENCE.find((candidate) => roles.includes(candidate));
  return role ? ROLE_LABELS[role] : null;
}

export function holdsAnyRole(held: readonly Role[], required: readonly Role[]): boolean {
  return required.some((role) => held.includes(role));
}
