import { PageHeader } from "@/components/molecules";
import { BuildingForm } from "@/components/organisms/BuildingForm";
import { readCommonBills, readPaymentAccounts } from "@/lib/building-accounts";
import { requireSuperAdmin, getBuilding } from "@/lib/session";

export default async function BuildingSettingsPage() {
  await requireSuperAdmin();
  const building = await getBuilding();
  if (!building) return <p>ساختمان یافت نشد.</p>;
  const accounts = readPaymentAccounts(building.settings);

  return (
    <>
      <PageHeader
        title="تنظیمات ساختمان"
        description="نام ساختمان، واحد پول، حساب‌های واریز، و قبوض مشاعات."
      />
      <BuildingForm
        name={building.name}
        address={building.address}
        currency={building.currency}
        operating={accounts.operating}
        reserve={accounts.reserve}
        bills={readCommonBills(building.settings)}
      />
    </>
  );
}
