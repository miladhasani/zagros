import { Card } from "@/components/atoms";
import { PageHeader } from "@/components/molecules";
import { TelegramBotForm } from "@/components/organisms/TelegramBotForm";
import { getBuilding, requireSuperAdmin } from "@/lib/session";
import { readTelegramBot, telegramCall } from "@/lib/telegram";

export default async function TelegramSettingsPage() {
  await requireSuperAdmin();
  const building = await getBuilding();
  if (!building) return <p>ساختمان یافت نشد.</p>;
  const settings = readTelegramBot(building.settings);
  const info = settings.token
    ? await telegramCall<{ url?: string; pending_update_count?: number; last_error_message?: string }>(settings.token, "getWebhookInfo")
    : null;

  return (
    <>
      <PageHeader
        title="ربات تلگرام"
        description="توکن ربات و آدرس عمومی سامانه را اینجا بگذارید. ربات بدهی شارژ و صندوق را تا پایان ماه جاری می‌گوید و شماره کارت واریز را همراه آن می‌فرستد."
      />
      <div className="mb-6 grid max-w-2xl gap-3">
        <Card>
          <h2 className="text-base font-semibold text-ink">دستورها</h2>
          <ul className="mt-3 grid gap-2 text-sm text-ink-muted">
            <li>
              <span className="font-medium text-ink" dir="ltr">/charge</span> شماره واحد — بدهی شارژ تا پایان ماه جاری و کارت واریز شارژ
            </li>
            <li>
              <span className="font-medium text-ink" dir="ltr">/reserve</span> شماره واحد — بدهی صندوق ذخیره تا پایان ماه جاری و کارت واریز صندوق
            </li>
          </ul>
        </Card>
      </div>
      <TelegramBotForm
        hasToken={Boolean(settings.token)}
        username={settings.username}
        enabled={settings.enabled}
        publicUrl={settings.publicUrl}
        webhookUrl={info && info.ok ? info.result.url || "" : ""}
        pendingUpdates={info && info.ok ? info.result.pending_update_count ?? 0 : null}
        webhookError={info && info.ok ? info.result.last_error_message || "" : info && !info.ok ? info.description : ""}
      />
    </>
  );
}
