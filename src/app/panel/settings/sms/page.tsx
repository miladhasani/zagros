import { PageHeader } from "@/components/molecules";
import { SmsReminderForm, SmsSettingsDialog } from "@/components/organisms/SmsSettings";
import { faMoney } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import {
  buildReminders,
  DEFAULT_CHARGE_TEMPLATE,
  DEFAULT_RESERVE_TEMPLATE,
  readSmsSettings,
  smsBalance,
} from "@/lib/sms";
import { FundType } from "@prisma/client";

export default async function SmsSettingsPage() {
  const user = await requireAdmin();
  const building = await prisma.building.findFirst();
  if (!building) return <p>ساختمان یافت نشد.</p>;
  const settings = readSmsSettings(building.settings);
  const currency = building.currency || "تومان";
  const balance = settings.apiKey ? await smsBalance(settings.apiKey) : null;
  const chargeTemplate = settings.chargeTemplate || DEFAULT_CHARGE_TEMPLATE;
  const reserveTemplate = settings.reserveTemplate || DEFAULT_RESERVE_TEMPLATE;
  const [charge, reserve] = await Promise.all([
    buildReminders([FundType.OPERATING], { charge: chargeTemplate, reserve: reserveTemplate }),
    buildReminders([FundType.RESERVE], { charge: chargeTemplate, reserve: reserveTemplate }),
  ]);

  return (
    <>
      <PageHeader
        title="پیامک"
        description="یادآوری بدهی از خط ایران‌پیامک. شارژ برای مستاجر واحد می‌رود و اگر مستاجری نباشد برای مالک. صندوق ذخیره فقط برای مالک است."
      />
      <div className="grid gap-6">
        {user.isSuperAdmin ? (
          <SmsSettingsDialog
            hasKey={Boolean(settings.apiKey)}
            lineNumber={settings.lineNumber}
            enabled={settings.enabled}
            chargeTemplate={chargeTemplate}
            reserveTemplate={reserveTemplate}
            balance={balance && balance.ok && balance.amount != null ? faMoney(balance.amount, "تومان") : ""}
            balanceError={balance && !balance.ok ? balance.description : ""}
          />
        ) : (
          <p className="text-sm text-ink-muted">
            {settings.enabled && settings.apiKey && settings.lineNumber
              ? "اتصال پیامک توسط مدیرکل انجام شده است."
              : "اتصال پیامک هنوز توسط مدیرکل کامل نشده است."}
          </p>
        )}
        <SmsReminderForm
          ready={settings.enabled && Boolean(settings.apiKey) && Boolean(settings.lineNumber)}
          currency={currency}
          chargeTemplate={chargeTemplate}
          reserveTemplate={reserveTemplate}
          charge={charge}
          reserve={reserve}
        />
      </div>
    </>
  );
}
