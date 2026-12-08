import { prisma } from "@/lib/prisma";
import { formatCardNumber, readLabelMap } from "@/lib/user";
import { faDigits } from "@/lib/format";

export const PROFILE_ENTITY = "User";
export const PROFILE_KIND = "profile";

export type ProfilePayload = {
  firstName: string;
  lastName: string;
  phone: string;
  phones: string[];
  phoneLabels: Record<string, string>;
  nationalId: string | null;
  cardNumbers: string[];
  cardLabels: Record<string, string>;
};

export type ProfileDiffLine = {
  label: string;
  before: string;
  after: string;
};

type ProfileUser = {
  firstName: string;
  lastName: string;
  phone: string;
  phones: string[];
  phoneLabels: unknown;
  nationalId: string | null;
  cardNumbers: string[];
  cardLabels: unknown;
};

export function profilePayloadFromUser(user: ProfileUser): ProfilePayload {
  const phones = user.phones.length ? user.phones : [user.phone].filter(Boolean);
  return {
    firstName: user.firstName,
    lastName: user.lastName,
    phone: phones[0] ?? user.phone,
    phones,
    phoneLabels: readLabelMap(user.phoneLabels),
    nationalId: user.nationalId,
    cardNumbers: user.cardNumbers,
    cardLabels: readLabelMap(user.cardLabels),
  };
}

export function readProfilePayload(value: unknown): ProfilePayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.firstName !== "string" || typeof row.lastName !== "string") return null;
  if (typeof row.phone !== "string" || !Array.isArray(row.phones) || !row.phones.every((item) => typeof item === "string")) {
    return null;
  }
  if (!Array.isArray(row.cardNumbers) || !row.cardNumbers.every((item) => typeof item === "string")) return null;
  const nationalId = row.nationalId == null ? null : typeof row.nationalId === "string" ? row.nationalId : null;
  if (row.nationalId != null && nationalId == null) return null;
  return {
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone,
    phones: row.phones,
    phoneLabels: readLabelMap(row.phoneLabels),
    nationalId,
    cardNumbers: row.cardNumbers,
    cardLabels: readLabelMap(row.cardLabels),
  };
}

function sameList(left: string[], right: string[]) {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

function sameLabels(left: Record<string, string>, right: Record<string, string>) {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return sameList(leftKeys, rightKeys) && leftKeys.every((key) => left[key] === right[key]);
}

export function sameProfile(current: ProfilePayload, next: ProfilePayload) {
  return (
    current.firstName === next.firstName &&
    current.lastName === next.lastName &&
    current.phone === next.phone &&
    sameList(current.phones, next.phones) &&
    sameLabels(current.phoneLabels, next.phoneLabels) &&
    current.nationalId === next.nationalId &&
    sameList(current.cardNumbers, next.cardNumbers) &&
    sameLabels(current.cardLabels, next.cardLabels)
  );
}

function formatPhones(phones: string[], labels: Record<string, string>) {
  if (!phones.length) return "—";
  return phones
    .map((phone) => {
      const text = faDigits(phone);
      const label = labels[phone]?.trim();
      return label ? `${text} (${label})` : text;
    })
    .join("، ");
}

function formatCards(cards: string[], labels: Record<string, string>) {
  if (!cards.length) return "—";
  return cards
    .map((card) => {
      const text = formatCardNumber(card);
      const label = labels[card]?.trim();
      return label ? `${text} (${label})` : text;
    })
    .join("، ");
}

export function profileDiffLines(current: ProfilePayload, next: ProfilePayload): ProfileDiffLine[] {
  const lines: ProfileDiffLine[] = [];
  if (current.firstName !== next.firstName) lines.push({ label: "نام", before: current.firstName || "—", after: next.firstName || "—" });
  if (current.lastName !== next.lastName) lines.push({ label: "نام خانوادگی", before: current.lastName || "—", after: next.lastName || "—" });
  if (
    current.phone !== next.phone ||
    !sameList(current.phones, next.phones) ||
    !sameLabels(current.phoneLabels, next.phoneLabels)
  ) {
    lines.push({
      label: "شماره موبایل",
      before: formatPhones(current.phones, current.phoneLabels),
      after: formatPhones(next.phones, next.phoneLabels),
    });
  }
  if (current.nationalId !== next.nationalId) {
    lines.push({
      label: "کد ملی",
      before: current.nationalId ? faDigits(current.nationalId) : "—",
      after: next.nationalId ? faDigits(next.nationalId) : "—",
    });
  }
  if (!sameList(current.cardNumbers, next.cardNumbers) || !sameLabels(current.cardLabels, next.cardLabels)) {
    lines.push({
      label: "شماره کارت",
      before: formatCards(current.cardNumbers, current.cardLabels),
      after: formatCards(next.cardNumbers, next.cardLabels),
    });
  }
  return lines;
}

export async function profileAvailabilityError(payload: ProfilePayload, userId: string) {
  const taken = await prisma.user.findFirst({
    where: {
      OR: [{ phone: { in: payload.phones } }, { phones: { hasSome: payload.phones } }],
      NOT: { id: userId },
    },
    select: { id: true },
  });
  if (taken) return "این شماره موبایل قبلاً ثبت شده است";
  if (payload.nationalId) {
    const takenNationalId = await prisma.user.findFirst({
      where: { nationalId: payload.nationalId, NOT: { id: userId } },
      select: { id: true },
    });
    if (takenNationalId) return "این کد ملی قبلاً ثبت شده است";
  }
  return null;
}

export async function commitProfile(userId: string, payload: ProfilePayload) {
  await prisma.user.update({
    where: { id: userId },
    data: {
      firstName: payload.firstName,
      lastName: payload.lastName,
      phone: payload.phone,
      phones: payload.phones,
      phoneLabels: payload.phoneLabels,
      nationalId: payload.nationalId,
      cardNumbers: payload.cardNumbers,
      cardLabels: payload.cardLabels,
    },
  });
}
