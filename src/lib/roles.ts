import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements, ownerAc } from "better-auth/plugins/organization/access";

/** What people can do. Server actions check these; the UI only hides what you can't use. */
const statement = {
  ...defaultStatements,
  delivery: ["record"],
  lot: ["manage"],
  payout: ["prepare", "approve"],
  pack: ["build", "sign"],
} as const;

export const ac = createAccessControl(statement);

export const roles = {
  owner: ac.newRole({ ...ownerAc.statements, delivery: ["record"], lot: ["manage"], payout: ["prepare", "approve"], pack: ["build", "sign"] }),
  manager: ac.newRole({ ...adminAc.statements, delivery: ["record"], lot: ["manage"], payout: ["prepare", "approve"] }),
  clerk: ac.newRole({ delivery: ["record"] }),
  committee: ac.newRole({ payout: ["approve"] }),
  compliance: ac.newRole({ pack: ["build", "sign"] }),
  viewer: ac.newRole({}),
};

export type RoleName = keyof typeof roles;

export const ROLE_LABEL: Record<RoleName, string> = {
  owner: "Admin",
  manager: "Factory manager",
  clerk: "Factory clerk",
  committee: "Committee member",
  compliance: "Compliance lead",
  viewer: "Viewer",
};

const can = (role: string | undefined, allowed: RoleName[]) => !!role && allowed.includes(role as RoleName);
export const canRecordDelivery = (r?: string) => can(r, ["owner", "manager", "clerk"]);
export const canManageLots = (r?: string) => can(r, ["owner", "manager"]);
export const canApprovePayout = (r?: string) => can(r, ["owner", "manager", "committee"]);
export const canSignPack = (r?: string) => can(r, ["owner", "compliance"]);
