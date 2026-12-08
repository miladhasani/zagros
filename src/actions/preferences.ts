"use server";

import {
  columnMapFromPreferences,
  isPageSize,
  isTableId,
  pageSizeMapFromPreferences,
  sanitizeStoredKeys,
} from "@/lib/column-preferences";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { Prisma } from "@prisma/client";

export async function saveTableColumnsAction(tableId: string, columns: string[]) {
  if (!isTableId(tableId)) return;
  const keys = sanitizeStoredKeys(columns);
  if (!keys) return;
  const user = await requireUser();

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const row = await tx.user.findUnique({
      where: { id: user.id },
      select: { preferences: true },
    });
    const current =
      row?.preferences && typeof row.preferences === "object" && !Array.isArray(row.preferences)
        ? { ...(row.preferences as Record<string, Prisma.JsonValue>) }
        : {};
    const existing = columnMapFromPreferences(current);
    await tx.user.update({
      where: { id: user.id },
      data: {
        preferences: {
          ...current,
          columns: { ...existing, [tableId]: keys },
        },
      },
    });
  });
}

export async function saveTablePageSizeAction(tableId: string, pageSize: number) {
  if (!isTableId(tableId) || !isPageSize(pageSize)) return;
  const user = await requireUser();

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;
    const row = await tx.user.findUnique({
      where: { id: user.id },
      select: { preferences: true },
    });
    const current =
      row?.preferences && typeof row.preferences === "object" && !Array.isArray(row.preferences)
        ? { ...(row.preferences as Record<string, Prisma.JsonValue>) }
        : {};
    const existing = pageSizeMapFromPreferences(current);
    await tx.user.update({
      where: { id: user.id },
      data: {
        preferences: {
          ...current,
          pageSizes: { ...existing, [tableId]: pageSize },
        },
      },
    });
  });
}
