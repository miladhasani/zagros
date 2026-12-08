import { PageHeader } from "@/components/molecules";
import { PollsBoard, type PollView } from "@/components/organisms/PollsBoard";
import { faDateTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { userWithAccess } from "@/lib/session";
import { displayName } from "@/lib/user";
import { PollStatus } from "@prisma/client";

export default async function PollsPage() {
  const { user, access } = await userWithAccess();
  const canManage = access.isStaff;
  const canVote = access.roles.has("OWNER") || access.roles.has("TENANT");
  const rows = await prisma.poll.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      options: {
        orderBy: { sortOrder: "asc" },
        include: { votes: { include: { voter: true } } },
      },
      votes: { where: { voterId: user.id }, select: { optionId: true } },
    },
  });

  const polls: PollView[] = rows.map((poll) => ({
    id: poll.id,
    question: poll.question,
    description: poll.description,
    status: poll.status,
    createdAt: faDateTime(poll.createdAt),
    myOptionId: poll.votes[0]?.optionId ?? null,
    total: poll.options.reduce((sum, option) => sum + option.votes.length, 0),
    options: poll.options.map((option) => ({
      id: option.id,
      label: option.label,
      count: option.votes.length,
      voters: canManage ? option.votes.map((vote) => displayName(vote.voter)) : [],
    })),
  }));

  const ordered = [
    ...polls.filter((poll) => poll.status === PollStatus.OPEN),
    ...polls.filter((poll) => poll.status === PollStatus.CLOSED),
  ];

  return (
    <>
      <PageHeader
        title="نظرسنجی"
        description={
          canManage
            ? "موضوع و تعداد گزینه‌ها را خودتان تعریف کنید. مالکان و مستاجران پس از ورود رأی می‌دهند و تا بسته شدن نظرسنجی می‌توانند رأی خود را عوض کنند."
            : "در نظرسنجی‌های باز شرکت کنید. هر نفر یک رأی دارد و تا زمانی که نظرسنجی باز است می‌تواند آن را تغییر دهد."
        }
      />
      <PollsBoard polls={ordered} canManage={canManage} canVote={canVote} />
    </>
  );
}
