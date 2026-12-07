import { StatementScreen } from "@/components/organisms/StatementScreen";
import { requireAdmin } from "@/lib/session";

export default async function BillingPage() {
  await requireAdmin();
  return (
    <StatementScreen
      fund="OPERATING"
      title="صدور شارژ واحدها"
      description="دوره ماهانه شارژ را بسازید و صادر کنید. سهم و مانده هر واحد در وضعیت واحدها است."
    />
  );
}
