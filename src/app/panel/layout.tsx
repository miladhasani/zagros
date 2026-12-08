import { PanelShell } from "@/components/templates/PanelLayout";
import { Card } from "@/components/atoms";
import { ColumnPreferencesProvider } from "@/components/organisms/ColumnChooser";
import { getAccess } from "@/lib/access";
import { columnMapFromPreferences, pageSizeMapFromPreferences } from "@/lib/column-preferences";
import { filterMenu, MENU, type MenuItem } from "@/lib/menu";
import { faDigits } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { getBuilding, getSessionUser } from "@/lib/session";
import { displayName } from "@/lib/user";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

function stampPendingCount(items: MenuItem[], count: number): MenuItem[] {
  return items.map((item) => {
    const children = item.children ? stampPendingCount(item.children, count) : undefined;
    if (item.id === "approvals") return { ...item, label: `تأیید تغییرات (${faDigits(count)})` };
    return children ? { ...item, children } : item;
  });
}

function stampFeedbackCount(items: MenuItem[], count: number): MenuItem[] {
  return items.map((item) => {
    const children = item.children ? stampFeedbackCount(item.children, count) : undefined;
    if (item.id === "feedback") return { ...item, label: `نظرات و انتقادات (${faDigits(count)})` };
    return children ? { ...item, children } : item;
  });
}

export default async function PanelRootLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.mustSetPassword) redirect("/login/set-password");

  const building = await getBuilding();
  const access = getAccess(user);
  const pendingCount = user.isSuperAdmin ? await prisma.pendingChange.count({ where: { kind: "profile" } }) : 0;
  const feedbackCount = access.isStaff
    ? await prisma.residentFeedback.count({ where: { status: "OPEN" } })
    : 0;
  let items = filterMenu(MENU, access.roles);
  if (pendingCount > 0) items = stampPendingCount(items, pendingCount);
  if (feedbackCount > 0) items = stampFeedbackCount(items, feedbackCount);

  if (!building?.setupComplete && !user.isSuperAdmin) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <Card className="max-w-md text-center">
          <h1 className="text-xl font-bold">سامانه در حال راه‌اندازی است</h1>
          <p className="mt-2 text-sm text-ink-muted">لطفاً بعداً مراجعه کنید.</p>
        </Card>
      </div>
    );
  }

  return (
    <PanelShell
      items={items}
      buildingName={building?.name ?? "ساختمان"}
      userName={displayName(user)}
    >
      <ColumnPreferencesProvider
        initial={columnMapFromPreferences(user.preferences)}
        pageSizes={pageSizeMapFromPreferences(user.preferences)}
      >
        {children}
      </ColumnPreferencesProvider>
    </PanelShell>
  );
}
