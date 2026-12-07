import { UnitRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type RoleLink = { userId: string; unitId: string; role: UnitRole };

export function isCurrentRole(role: { validTo: Date | null; user?: { deletedAt: Date | null } }) {
  return role.validTo == null && !role.user?.deletedAt;
}

export async function syncRoles(scope: { userId: string } | { unitId: string }, desired: RoleLink[]) {
  const existing = await prisma.userUnitRole.findMany({ where: scope });
  const key = (row: RoleLink) => `${row.userId}:${row.unitId}:${row.role}`;
  const wanted = new Set(desired.map(key));
  const have = new Set(existing.map((row) => key(row)));
  const now = new Date();

  for (const row of existing) {
    const keep = wanted.has(key(row));
    if (keep && row.validTo) {
      await prisma.userUnitRole.update({
        where: { id: row.id },
        data: { validTo: null, validFrom: now },
      });
    } else if (!keep && !row.validTo) {
      await prisma.userUnitRole.update({
        where: { id: row.id },
        data: { validTo: now },
      });
    }
  }

  const missing = desired.filter((row) => !have.has(key(row)));
  if (missing.length) await prisma.userUnitRole.createMany({ data: missing });
}
