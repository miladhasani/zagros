"use server";

import { hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { UnitRole } from "@prisma/client";
import { writeAudit } from "@/lib/audit";
import { randomPassword } from "@/lib/files";
import { faDigits } from "@/lib/format";
import { normalizeIranianMobile } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { normalizeUnitInput, type NormalizedUnit } from "@/lib/unit-input";
import { parseUnitsCsv, splitList } from "@/lib/units-csv";
import { syncRoles } from "@/lib/occupancy";
import { displayName, isValidNationalId, userPhones } from "@/lib/user";

const MAX_CSV_BYTES = 1_000_000;

function revalidateUnits() {
  revalidatePath("/panel/settings/units");
  revalidatePath("/panel/unit/info");
  revalidatePath("/panel/settings/users");
  revalidatePath("/panel/debts");
}

async function saveUnit(input: {
  id?: string;
  data: NormalizedUnit;
  ownerIds: string[];
  tenantIds: string[];
}) {
  const unit = input.id
    ? await prisma.unit.update({ where: { id: input.id }, data: input.data })
    : await prisma.unit.create({ data: input.data });

  await syncRoles({ unitId: unit.id }, [
    ...input.ownerIds.map((userId) => ({ userId, unitId: unit.id, role: UnitRole.OWNER })),
    ...input.tenantIds.map((userId) => ({ userId, unitId: unit.id, role: UnitRole.TENANT })),
  ]);
  return unit;
}

export async function upsertUnitAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const normalized = normalizeUnitInput({
    number: String(formData.get("number") ?? ""),
    floor: String(formData.get("floor") ?? ""),
    areaM2: String(formData.get("areaM2") ?? ""),
    parkingCount: String(formData.get("parkingCount") ?? ""),
    storageCount: String(formData.get("storageCount") ?? ""),
    electricityBillId: String(formData.get("electricityBillId") ?? ""),
    gasBillId: String(formData.get("gasBillId") ?? ""),
    waterBillId: String(formData.get("waterBillId") ?? ""),
    propertyId: String(formData.get("propertyId") ?? ""),
    postalCode: String(formData.get("postalCode") ?? ""),
    residentCount: String(formData.get("residentCount") ?? "0"),
    notes: String(formData.get("notes") ?? ""),
    phoneLines: formData.getAll("phoneLine").map(String),
  });
  if ("error" in normalized) return { error: normalized.error };

  const ownerIds = [...new Set(formData.getAll("ownerUser").map(String).filter(Boolean))];
  const tenantIds = [...new Set(formData.getAll("tenantUser").map(String).filter(Boolean))];
  const unit = await saveUnit({
    id: id || undefined,
    data: normalized.data,
    ownerIds,
    tenantIds,
  });

  await writeAudit({
    actorId: actor.id,
    action: id ? "update" : "create",
    entity: "Unit",
    entityId: unit.id,
    after: { number: unit.number, ownerIds, tenantIds },
  });
  revalidateUnits();
  return { ok: true, id: unit.id };
}

export async function deleteUnitAction(id: string) {
  const actor = await requireAdmin();
  await prisma.unit.delete({ where: { id } });
  await writeAudit({ actorId: actor.id, action: "delete", entity: "Unit", entityId: id });
  revalidateUnits();
}

type PhoneHit = { id: string; isActive: boolean } | { conflict: true };

function indexPhones(
  users: { id: string; phone: string; phones: string[]; isActive: boolean }[],
) {
  const index = new Map<string, PhoneHit>();
  for (const user of users) {
    for (const raw of userPhones(user)) {
      const phone = normalizeIranianMobile(raw);
      if (!phone) continue;
      const current = index.get(phone);
      if (current && ("conflict" in current || current.id !== user.id)) {
        index.set(phone, { conflict: true });
      } else if (!current) {
        index.set(phone, { id: user.id, isActive: user.isActive });
      }
    }
  }
  return index;
}

type PersonDraft = {
  phone: string;
  firstName: string;
  lastName: string;
  nationalId: string | null;
};

function nationalIdsFromNotes(notes: string, role: "مالک" | "مستاجر") {
  const match = notes.match(new RegExp(`کد ملی ${role}:\\s*(\\d+(?:\\|\\d+)*)`));
  if (!match) return [];
  return match[1].split("|");
}

function paired(phones: string[], values: string[]) {
  if (values.length === phones.length) return values;
  return phones.map(() => "");
}

function peopleFromRow(
  rawPhones: string,
  rawFirst: string,
  rawLast: string,
  rawNationalIds: string,
  notes: string,
  role: "مالک" | "مستاجر",
): { people: PersonDraft[] } | { error: string } {
  const phones: string[] = [];
  for (const token of splitList(rawPhones)) {
    const phone = normalizeIranianMobile(token);
    if (!phone) return { error: `${role} «${token}» شماره موبایل معتبر نیست` };
    if (!phones.includes(phone)) phones.push(phone);
  }
  const nationalIds = splitList(rawNationalIds).length
    ? splitList(rawNationalIds)
    : nationalIdsFromNotes(notes, role);
  const firstNames = paired(phones, splitList(rawFirst));
  const lastNames = paired(phones, splitList(rawLast));
  const ids = paired(phones, nationalIds);
  return {
    people: phones.map((phone, index) => {
      const firstName = firstNames[index]?.trim() ?? "";
      const lastName = lastNames[index]?.trim() ?? "";
      const nationalId = (ids[index] ?? "").replace(/\D/g, "");
      if (!firstName && !lastName) {
        return { phone, firstName: role, lastName: phone, nationalId: nationalId || null };
      }
      return { phone, firstName, lastName, nationalId: nationalId || null };
    }),
  };
}

function rememberPerson(drafts: Map<string, PersonDraft>, person: PersonDraft) {
  const current = drafts.get(person.phone);
  if (!current) {
    drafts.set(person.phone, { ...person });
    return;
  }
  const placeholder = current.lastName === current.phone;
  const incomingPlaceholder =
    person.lastName === person.phone && (person.firstName === "مالک" || person.firstName === "مستاجر");
  if (placeholder && !incomingPlaceholder) {
    current.firstName = person.firstName;
    current.lastName = person.lastName;
  }
  if (!current.nationalId && person.nationalId) current.nationalId = person.nationalId;
}

export async function importUnitsAction(_: unknown, formData: FormData) {
  const actor = await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "فایل را انتخاب کنید" };
  if (!file.name.toLowerCase().endsWith(".csv")) return { error: "فقط فایل CSV پذیرفته می‌شود" };
  if (file.size > MAX_CSV_BYTES) return { error: "حجم فایل باید کمتر از ۱ مگابایت باشد" };

  const parsed = parseUnitsCsv(await file.text());
  if ("error" in parsed) return { error: parsed.error };

  const users = await prisma.user.findMany({
    select: { id: true, phone: true, phones: true, isActive: true, nationalId: true },
  });
  const phones = indexPhones(users);
  const takenNationalIds = new Set(
    users.map((user) => user.nationalId).filter((id): id is string => Boolean(id)),
  );
  const errors: string[] = [];
  const ready: { data: NormalizedUnit; ownerPhones: string[]; tenantPhones: string[] }[] = [];
  const drafts = new Map<string, PersonDraft>();
  const seen = new Set<string>();

  for (const row of parsed.rows) {
    const prefix = `ردیف ${faDigits(row.line)}`;
    const normalized = normalizeUnitInput({
      number: row.number,
      floor: row.floor,
      areaM2: row.areaM2,
      parkingCount: row.parkingCount,
      storageCount: row.storageCount,
      electricityBillId: row.electricityBillId,
      gasBillId: row.gasBillId,
      waterBillId: row.waterBillId,
      propertyId: row.propertyId,
      postalCode: row.postalCode,
      residentCount: row.residentCount,
      notes: row.notes,
      phoneLines: splitList(row.phoneLines),
    });
    if ("error" in normalized) {
      errors.push(`${prefix}: ${normalized.error}`);
      continue;
    }
    if (seen.has(normalized.data.number)) {
      errors.push(`${prefix}: شماره واحد تکراری است`);
      continue;
    }

    const owners = peopleFromRow(
      row.owners,
      row.ownerNames,
      row.ownerLastNames,
      row.ownerNationalIds,
      row.notes,
      "مالک",
    );
    if ("error" in owners) {
      errors.push(`${prefix}: ${owners.error}`);
      continue;
    }
    const tenants = peopleFromRow(
      row.tenants,
      row.tenantNames,
      row.tenantLastNames,
      row.tenantNationalIds,
      row.notes,
      "مستاجر",
    );
    if ("error" in tenants) {
      errors.push(`${prefix}: ${tenants.error}`);
      continue;
    }
    const blocked = [...owners.people, ...tenants.people]
      .map((person) => accountProblem(person.phone, phones))
      .find((problem) => problem);
    if (blocked) {
      errors.push(`${prefix}: ${blocked}`);
      continue;
    }

    seen.add(normalized.data.number);
    for (const person of [...owners.people, ...tenants.people]) {
      if (!phones.has(person.phone)) rememberPerson(drafts, person);
    }
    ready.push({
      data: normalized.data,
      ownerPhones: owners.people.map((person) => person.phone),
      tenantPhones: tenants.people.map((person) => person.phone),
    });
  }

  if (!ready.length) {
    return { error: "هیچ واحدی وارد نشد", errors: errors.slice(0, 50) };
  }

  const pendingUsers: (PersonDraft & { password: string; passwordHash: string })[] = [];
  for (const draft of drafts.values()) {
    const nationalId =
      draft.nationalId && isValidNationalId(draft.nationalId) && !takenNationalIds.has(draft.nationalId)
        ? draft.nationalId
        : null;
    if (nationalId) takenNationalIds.add(nationalId);
    pendingUsers.push({
      ...draft,
      nationalId,
      password: randomPassword(),
      passwordHash: "",
    });
  }
  await Promise.all(
    pendingUsers.map(async (draft) => {
      draft.passwordHash = await hash(draft.password, 10);
    }),
  );

  const existing = await prisma.unit.findMany({ select: { id: true, number: true } });
  const byNumber = new Map(existing.map((unit) => [unit.number, unit.id]));
  const idByPhone = new Map<string, string>();
  for (const [phone, hit] of phones) {
    if (!("conflict" in hit) && hit.isActive) idByPhone.set(phone, hit.id);
  }

  let created = 0;
  let updated = 0;
  try {
    const counts = await prisma.$transaction(
      async (tx) => {
        for (const draft of pendingUsers) {
          const user = await tx.user.create({
            data: {
              firstName: draft.firstName,
              lastName: draft.lastName,
              phone: draft.phone,
              phones: [draft.phone],
              nationalId: draft.nationalId,
              mustSetPassword: true,
              passwordHash: draft.passwordHash,
            },
          });
          idByPhone.set(draft.phone, user.id);
        }

        let createdCount = 0;
        let updatedCount = 0;
        for (const row of ready) {
          const id = byNumber.get(row.data.number);
          const unit = id
            ? await tx.unit.update({ where: { id }, data: row.data })
            : await tx.unit.create({ data: row.data });
          await tx.userUnitRole.deleteMany({ where: { unitId: unit.id } });
          const ownerIds = row.ownerPhones.map((phone) => idByPhone.get(phone));
          const tenantIds = row.tenantPhones.map((phone) => idByPhone.get(phone));
          if (ownerIds.some((id) => !id) || tenantIds.some((id) => !id)) {
            throw new Error("user missing");
          }
          const roleRows = [
            ...ownerIds.map((userId) => ({ userId: userId as string, unitId: unit.id, role: UnitRole.OWNER })),
            ...tenantIds.map((userId) => ({ userId: userId as string, unitId: unit.id, role: UnitRole.TENANT })),
          ];
          if (roleRows.length) await tx.userUnitRole.createMany({ data: roleRows });
          if (id) updatedCount += 1;
          else createdCount += 1;
        }
        return { created: createdCount, updated: updatedCount };
      },
      { timeout: 30_000 },
    );
    created = counts.created;
    updated = counts.updated;
  } catch {
    return { error: "ذخیره واحدها انجام نشد. دوباره تلاش کنید." };
  }

  const createdUsers = pendingUsers.map((draft) => ({
    name: displayName({ firstName: draft.firstName, lastName: draft.lastName }),
    phone: draft.phone,
    password: draft.password,
  }));

  await writeAudit({
    actorId: actor.id,
    action: "import",
    entity: "Unit",
    after: { created, updated, usersCreated: createdUsers.length, failed: errors.length },
  });
  revalidateUnits();
  return {
    ok: true as const,
    created,
    updated,
    createdUsers,
    errors: errors.slice(0, 50),
  };
}

function accountProblem(phone: string, index: Map<string, PhoneHit>) {
  const hit = index.get(phone);
  if (!hit) return null;
  if ("conflict" in hit) return `شماره ${phone} به چند کاربر تعلق دارد`;
  if (!hit.isActive) return `کاربر ${phone} غیرفعال است`;
  return null;
}
