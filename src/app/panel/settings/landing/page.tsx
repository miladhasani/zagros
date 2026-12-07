import {
  deleteAnnouncementAction,
  deletePlanAction,
  deleteUtilityBillAction,
} from "@/actions/landing";
import { FormDialog, PageHeader } from "@/components/molecules";
import {
  AnnouncementForm,
  DeleteButton,
  FuturePlanForm,
  UtilityBillForm,
} from "@/components/organisms/CmsForms";
import { DateSpan } from "@/components/atoms";
import { DataTable } from "@/components/organisms/DataTable";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

export default async function LandingCmsPage() {
  await requireAdmin();
  const [news, bills, plans] = await Promise.all([
    prisma.announcement.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.utilityBill.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.futurePlan.findMany({ orderBy: { createdAt: "desc" } }),
  ]);

  return (
    <>
      <PageHeader title="محتوای صفحه اصلی" description="اخبار، قبض‌ها و برنامه‌هایی که در صفحه عمومی دیده می‌شوند." />
      <section className="grid gap-3">
        <h2 className="font-semibold">اخبار</h2>
        <FormDialog label="خبر جدید" title="خبر جدید" size="md">
          <AnnouncementForm />
        </FormDialog>
      <DataTable
        id="landing-news"
        rows={news}
        rowKey={(row) => row.id}
        emptyTitle="خبری نیست"
        mobileTitle={(row) => row.title}
        columns={[
          { key: "title", header: "عنوان", render: (row) => row.title },
          { key: "date", header: "تاریخ", render: (row) => <DateSpan value={row.createdAt} /> },
          {
            key: "actions",
            header: "عملیات",
            render: (row) => <DeleteButton action={deleteAnnouncementAction.bind(null, row.id)} />,
          },
        ]}
      />
      </section>
      <section className="mt-8 grid gap-3">
        <h2 className="font-semibold">قبض‌ها</h2>
        <FormDialog label="قبض مشاع" title="قبض مشاع" size="md">
          <UtilityBillForm />
        </FormDialog>
      <DataTable
        id="landing-bills"
        rows={bills}
        rowKey={(row) => row.id}
        emptyTitle="قبضی نیست"
        mobileTitle={(row) => row.type}
        columns={[
          { key: "type", header: "نوع", render: (row) => row.type },
          { key: "period", header: "دوره", render: (row) => <DateSpan value={row.periodLabel} /> },
          {
            key: "actions",
            header: "عملیات",
            render: (row) => <DeleteButton action={deleteUtilityBillAction.bind(null, row.id)} />,
          },
        ]}
      />
      </section>
      <section className="mt-8 grid gap-3">
        <h2 className="font-semibold">برنامه‌ها</h2>
        <FormDialog label="برنامه آینده" title="برنامه آینده" size="md">
          <FuturePlanForm />
        </FormDialog>
      <DataTable
        id="landing-plans"
        rows={plans}
        rowKey={(row) => row.id}
        emptyTitle="برنامه‌ای نیست"
        mobileTitle={(row) => row.title}
        columns={[
          { key: "title", header: "عنوان", render: (row) => row.title },
          { key: "date", header: "زمان", render: (row) => <DateSpan value={row.targetDate} /> },
          {
            key: "actions",
            header: "عملیات",
            render: (row) => <DeleteButton action={deletePlanAction.bind(null, row.id)} />,
          },
        ]}
      />
      </section>
    </>
  );
}
