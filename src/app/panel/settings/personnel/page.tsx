import { PageHeader } from "@/components/molecules";
import { PersonnelBoard, type PersonnelValue } from "@/components/organisms/PersonnelBoard";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

export default async function PersonnelPage() {
  await requireAdmin();
  const [people, kinds] = await Promise.all([
    prisma.personnel.findMany({
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { createdAt: "desc" }],
      include: {
        documents: {
          orderBy: { createdAt: "asc" },
          include: { kind: { select: { id: true, name: true } } },
        },
      },
    }),
    prisma.documentKind.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

  const rows: PersonnelValue[] = people.map((person) => ({
    id: person.id,
    firstName: person.firstName,
    lastName: person.lastName,
    birthday: person.birthday ? person.birthday.toISOString() : null,
    nationalId: person.nationalId,
    insuranceNumber: person.insuranceNumber,
    phone1: person.phone1,
    phone2: person.phone2,
    address: person.address,
    cardNumber: person.cardNumber,
    iban: person.iban,
    documents: person.documents.map((document) => ({
      id: document.id,
      fileName: document.fileName,
      filePath: document.filePath,
      kindId: document.kindId ?? "",
      kindName: document.kind?.name ?? "",
    })),
  }));

  return (
    <>
      <PageHeader
        title="همکاران"
        description="افراد و شرکت‌هایی که ساختمان با آن‌ها کار می‌کند. پر کردن همه موردها اختیاری است."
      />
      <PersonnelBoard people={rows} kinds={kinds} />
    </>
  );
}
