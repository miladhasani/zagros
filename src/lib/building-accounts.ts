import { faDigits } from "@/lib/format";
import { normalizeLandline, toLatinDigits } from "@/lib/phone";
import { isValidCardNumber, sanitizeCardNumberInput } from "@/lib/user";

export type PaymentAccount = {
  cardNumber: string;
  cvv2: string;
  expire: string;
  iban: string;
};

export type BuildingPaymentAccounts = {
  operating: PaymentAccount;
  reserve: PaymentAccount;
};

const emptyAccount = (): PaymentAccount => ({
  cardNumber: "",
  cvv2: "",
  expire: "",
  iban: "",
});

export type ElectricityBill = {
  billId: string;
  fileNumber: string;
  subscription: string;
  meterBody: string;
};

export type WaterBill = {
  billId: string;
  meterSerial: string;
  fileNumber: string;
};

export type GasBill = {
  billId: string;
  meterSerial: string;
  subscription: string;
};

export type CommonBills = {
  electricity: ElectricityBill;
  water: WaterBill;
  gas: GasBill;
  telephone: string;
};

const emptyElectricity = (): ElectricityBill => ({
  billId: "",
  fileNumber: "",
  subscription: "",
  meterBody: "",
});

const emptyWater = (): WaterBill => ({
  billId: "",
  meterSerial: "",
  fileNumber: "",
});

const emptyGas = (): GasBill => ({
  billId: "",
  meterSerial: "",
  subscription: "",
});

const emptyBills = (): CommonBills => ({
  electricity: emptyElectricity(),
  water: emptyWater(),
  gas: emptyGas(),
  telephone: "",
});

export function readCommonBills(settings: unknown): CommonBills {
  const bills = record(record(settings).commonBills);
  return {
    electricity: readElectricity(bills.electricity),
    water: readWater(bills.water),
    gas: readGas(bills.gas),
    telephone: normalizeLandline(text(bills.telephone)),
  };
}

export function parseCommonBills(formData: FormData): { bills: CommonBills; error?: string } {
  const telephoneRaw = String(formData.get("commonPhone") ?? "");
  const telephoneDigits = toLatinDigits(telephoneRaw).replace(/\D/g, "");
  const telephone = normalizeLandline(telephoneRaw);
  if (telephoneDigits && !telephone) {
    return { bills: emptyBills(), error: "شماره تلفن مشاعات باید ۸ رقم باشد" };
  }
  return {
    bills: {
      electricity: {
        billId: digitsOnly(formData.get("electricityBill")),
        fileNumber: code(formData.get("electricityFile")),
        subscription: code(formData.get("electricitySubscription")),
        meterBody: code(formData.get("electricityMeterBody")),
      },
      water: {
        billId: digitsOnly(formData.get("waterBill")),
        meterSerial: code(formData.get("waterMeterSerial")),
        fileNumber: code(formData.get("waterFile")),
      },
      gas: {
        billId: digitsOnly(formData.get("gasBill")),
        meterSerial: code(formData.get("gasMeterSerial")),
        subscription: code(formData.get("gasSubscription")),
      },
      telephone,
    },
  };
}

export function formatCodeInput(raw: string) {
  return faDigits(code(raw));
}

export function readPaymentAccounts(settings: unknown): BuildingPaymentAccounts {
  const accounts = record(record(settings).paymentAccounts);
  return {
    operating: readAccount(accounts.operating),
    reserve: readAccount(accounts.reserve),
  };
}

export function parsePaymentAccount(formData: FormData, prefix: string): { account: PaymentAccount; error?: string } {
  const cardNumber = sanitizeCardNumberInput(String(formData.get(`${prefix}Card`) ?? ""));
  const cvv2 = toLatinDigits(String(formData.get(`${prefix}Cvv2`) ?? "")).replace(/\D/g, "").slice(0, 4);
  const expireYear = toLatinDigits(String(formData.get(`${prefix}Year`) ?? "")).replace(/\D/g, "").slice(0, 2);
  const expireMonth = toLatinDigits(String(formData.get(`${prefix}Month`) ?? "")).replace(/\D/g, "").slice(0, 2);
  const iban = normalizeIban(String(formData.get(`${prefix}Iban`) ?? ""));
  const expireResult = combineExpire(expireYear, expireMonth);
  if (expireResult.error) return { account: emptyAccount(), error: expireResult.error };

  if (cardNumber && !isValidCardNumber(cardNumber)) return { account: emptyAccount(), error: "شماره کارت باید ۱۶ رقم معتبر باشد" };
  if (cvv2 && (cvv2.length < 3 || cvv2.length > 4)) return { account: emptyAccount(), error: "CVV2 باید ۳ یا ۴ رقم باشد" };
  if (iban && !isValidIranianIban(iban)) return { account: emptyAccount(), error: "شماره شبا معتبر نیست" };
  const expire = expireResult.expire;

  return { account: { cardNumber, cvv2, expire, iban } };
}

export function expireParts(expire: string) {
  const digits = toLatinDigits(expire).replace(/\D/g, "").slice(0, 4);
  return {
    year: faDigits(digits.slice(0, 2)),
    month: faDigits(digits.slice(2, 4)),
  };
}

export function formatDigitInput(raw: string, max: number) {
  return faDigits(toLatinDigits(raw).replace(/\D/g, "").slice(0, max));
}

export function formatIbanInput(raw: string) {
  const digits = ibanDigits(raw);
  if (!digits) return "";
  const groups = digits.match(/.{1,4}/g)?.join(" ") ?? digits;
  return `IR${faDigits(groups)}`;
}

export function formatCvvInput(raw: string) {
  return faDigits(toLatinDigits(raw).replace(/\D/g, "").slice(0, 4));
}

function readAccount(value: unknown): PaymentAccount {
  const row = record(value);
  return {
    cardNumber: text(row.cardNumber),
    cvv2: text(row.cvv2),
    expire: text(row.expire),
    iban: text(row.iban),
  };
}

export function normalizeIban(raw: string) {
  const digits = ibanDigits(raw);
  return digits ? `IR${digits}` : "";
}

function ibanDigits(raw: string) {
  let text = toLatinDigits(raw).replace(/\s/g, "").toUpperCase();
  if (text.startsWith("IR")) text = text.slice(2);
  return text.replace(/\D/g, "").slice(0, 24);
}

function combineExpire(year: string, month: string): { expire: string; error?: string } {
  if (!year && !month) return { expire: "" };
  if (!year || !month) return { expire: "", error: "ماه و سال انقضا را با هم وارد کنید" };
  const paddedMonth = month.padStart(2, "0");
  const paddedYear = year.padStart(2, "0");
  const monthNumber = Number(paddedMonth);
  if (monthNumber < 1 || monthNumber > 12) return { expire: "", error: "ماه انقضا باید بین ۰۱ و ۱۲ باشد" };
  return { expire: `${paddedYear}${paddedMonth}` };
}

export function isValidIranianIban(iban: string) {
  if (!/^IR\d{24}$/.test(iban)) return false;
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
  let expanded = "";
  for (const char of rearranged) {
    const code = char.charCodeAt(0);
    expanded += code >= 65 && code <= 90 ? String(code - 55) : char;
  }
  let remainder = 0;
  for (const char of expanded) {
    remainder = (remainder * 10 + Number(char)) % 97;
  }
  return remainder === 1;
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function digitsOnly(value: unknown) {
  return toLatinDigits(text(value)).replace(/\D/g, "").slice(0, 20);
}

function code(value: unknown) {
  return toLatinDigits(text(value)).replace(/[^0-9A-Za-z-]/g, "").slice(0, 32);
}

function readElectricity(value: unknown): ElectricityBill {
  if (typeof value === "string") return { ...emptyElectricity(), billId: digitsOnly(value) };
  const row = record(value);
  return {
    billId: digitsOnly(row.billId),
    fileNumber: code(row.fileNumber),
    subscription: code(row.subscription),
    meterBody: code(row.meterBody),
  };
}

function readWater(value: unknown): WaterBill {
  if (typeof value === "string") return { ...emptyWater(), billId: digitsOnly(value) };
  const row = record(value);
  return {
    billId: digitsOnly(row.billId),
    meterSerial: code(row.meterSerial),
    fileNumber: code(row.fileNumber),
  };
}

function readGas(value: unknown): GasBill {
  if (typeof value === "string") return { ...emptyGas(), billId: digitsOnly(value) };
  const row = record(value);
  return {
    billId: digitsOnly(row.billId),
    meterSerial: code(row.meterSerial),
    subscription: code(row.subscription),
  };
}
