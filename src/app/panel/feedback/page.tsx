import { PageHeader } from "@/components/molecules";
import { FeedbackBoard, type FeedbackItem } from "@/components/organisms/FeedbackBoard";
import { faDateTime, faDigits } from "@/lib/format";
import { isCurrentRole } from "@/lib/occupancy";
import { prisma } from "@/lib/prisma";
import { userWithAccess } from "@/lib/session";
import { displayName } from "@/lib/user";
import { ResidentFeedbackStatus } from "@prisma/client";

export default async function FeedbackPage() {
  const { user, access } = await userWithAccess();
  const canReview = access.isStaff;
  const rows = await prisma.residentFeedback.findMany({
    where: canReview ? undefined : { authorId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      author: { include: { unitRoles: { include: { unit: true, user: true } } } },
      reviewer: true,
    },
  });

  const items: FeedbackItem[] = rows.map((row) => ({
    id: row.id,
    subject: row.subject,
    body: row.body,
    status: row.status,
    reply: row.reply,
    createdAt: faDateTime(row.createdAt),
    repliedAt: row.repliedAt ? faDateTime(row.repliedAt) : "",
    authorName: displayName(row.author),
    units: row.author.unitRoles
      .filter((link) => isCurrentRole(link))
      .map((link) => `واحد ${faDigits(link.unit.number)}`)
      .filter((label, index, all) => all.indexOf(label) === index)
      .join("، "),
    reviewerName: row.reviewer ? displayName(row.reviewer) : "",
  }));

  const ordered = canReview
    ? [
        ...items.filter((item) => item.status === ResidentFeedbackStatus.OPEN).reverse(),
        ...items.filter((item) => item.status === ResidentFeedbackStatus.ANSWERED),
      ]
    : items;

  return (
    <>
      <PageHeader
        title="نظرات و انتقادات"
        description={
          canReview
            ? "پیام ساکنان برای بررسی هیئت مدیره. پاسخ شما برای فرستنده نمایش داده می‌شود."
            : "نظر یا انتقاد خود را برای هیئت مدیره بفرستید. تا زمان بررسی، وضعیت پیام در انتظار می‌ماند و پاسخ اینجا دیده می‌شود."
        }
      />
      <FeedbackBoard items={ordered} canReview={canReview} />
    </>
  );
}
