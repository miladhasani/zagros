import { PageHeader } from "@/components/molecules";
import { ApprovalsBoard, type ApprovalRequest } from "@/components/organisms/ApprovalsBoard";
import { faDateTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { PROFILE_KIND, profileDiffLines, profilePayloadFromUser, readProfilePayload } from "@/lib/profile-change";
import { requireSuperAdmin } from "@/lib/session";
import { displayName } from "@/lib/user";

export default async function ApprovalsPage() {
  await requireSuperAdmin();
  const changes = await prisma.pendingChange.findMany({
    where: { kind: PROFILE_KIND },
    orderBy: { createdAt: "asc" },
    include: { actor: true },
  });

  const requests: ApprovalRequest[] = changes.flatMap((change) => {
    const next = readProfilePayload(change.payload);
    if (!next) return [];
    return [
      {
        id: change.id,
        name: displayName(change.actor),
        submittedAt: faDateTime(change.createdAt),
        lines: profileDiffLines(profilePayloadFromUser(change.actor), next),
      },
    ];
  });

  return (
    <>
      <PageHeader
        title="تأیید تغییرات"
        description="ویرایش پروفایل دیگران تا تأیید شما اعمال نمی‌شود. رد کردن، درخواست را کنار می‌گذارد و اطلاعات فعلی می‌ماند."
      />
      <ApprovalsBoard requests={requests} />
    </>
  );
}
