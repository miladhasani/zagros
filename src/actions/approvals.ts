"use server";

import { revalidatePath } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import {
  PROFILE_KIND,
  commitProfile,
  profileAvailabilityError,
  profilePayloadFromUser,
  readProfilePayload,
} from "@/lib/profile-change";
import { requireSuperAdmin } from "@/lib/session";

function revalidateApprovals() {
  revalidatePath("/panel", "layout");
  revalidatePath("/panel/settings/approvals");
  revalidatePath("/panel/account/profile");
  revalidatePath("/panel/settings/users");
}

export async function approvePendingChangeAction(id: string) {
  const actor = await requireSuperAdmin();
  const change = await prisma.pendingChange.findUnique({
    where: { id },
    include: { actor: true },
  });
  if (!change || change.kind !== PROFILE_KIND) return { error: "این درخواست پیدا نشد" };
  const payload = readProfilePayload(change.payload);
  if (!payload || !payload.phones.length || payload.phone !== payload.phones[0]) {
    return { error: "درخواست نامعتبر است" };
  }
  const availabilityError = await profileAvailabilityError(payload, change.entityId);
  if (availabilityError) return { error: availabilityError };

  const before = profilePayloadFromUser(change.actor);
  await commitProfile(change.entityId, payload);
  await prisma.pendingChange.delete({ where: { id } });
  await writeAudit({
    actorId: actor.id,
    action: "approve_profile",
    entity: "User",
    entityId: change.entityId,
    before,
    after: { ...payload, requestedById: change.actorId },
  });
  revalidateApprovals();
  return { ok: true };
}

export async function rejectPendingChangeAction(id: string) {
  const actor = await requireSuperAdmin();
  const change = await prisma.pendingChange.findUnique({ where: { id } });
  if (!change || change.kind !== PROFILE_KIND) return { error: "این درخواست پیدا نشد" };
  await prisma.pendingChange.delete({ where: { id } });
  await writeAudit({
    actorId: actor.id,
    action: "reject_profile",
    entity: "User",
    entityId: change.entityId,
    before: readProfilePayload(change.payload) ?? change.payload,
  });
  revalidateApprovals();
  return { ok: true };
}
