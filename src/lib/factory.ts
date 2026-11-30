/** 勤豐工商顧問有限公司：工廠登記進度與專案應收帳款規則。 */
export const COMPANIES = ["施慶豐記帳及報稅代理人事務所", "勤豐工商顧問有限公司"] as const;
export type Company = (typeof COMPANIES)[number];
export const FACTORY_COMPANY: Company = "勤豐工商顧問有限公司";

export const FACTORY_STAGES = ["送件環保", "環保核准", "送件工商科", "現場會勘", "核准結案"] as const;
export type FactoryStage = (typeof FACTORY_STAGES)[number];
/** 報價後未成交、不接案的結案狀態（不在一般進度流程內）。 */
export const FACTORY_LOST_STAGE = "未成交結案";
/** 已結束的案件：核准結案或未成交結案。 */
export const isFactoryClosed = (stage: string) => stage === "核准結案" || stage === FACTORY_LOST_STAGE;

/** 環保：委託代辦、免跑環保、客戶自行跑環保；後兩者直接從送件工商科開始。 */
export const ENV_MODES = ["需跑環保", "免跑環保", "客戶自辦環保", "只跑環保"] as const;
export const needsEnv = (mode: string | null | undefined) => mode === "需跑環保" || mode === "只跑環保";
/** 只跑環保：只辦環保判定，環保核准即結案，不送工商科、不會勘。 */
export const envOnly = (mode: string | null | undefined) => mode === "只跑環保";

export function factoryInitialStage(envMode: string): FactoryStage {
  return needsEnv(envMode) ? "送件環保" : "送件工商科";
}

/** 下一階段；現場會勘為選辦，送件工商科之後可選會勘或直接結案（skipInspection）。 */
export function nextFactoryStage(stage: string, skipInspection = false, envMode?: string | null): FactoryStage {
  if (envOnly(envMode) && (stage === "送件環保" || stage === "環保核准")) return stage === "送件環保" ? "環保核准" : "核准結案";
  if (stage === "送件工商科" && skipInspection) return "核准結案";
  const i = FACTORY_STAGES.indexOf(stage as FactoryStage);
  return FACTORY_STAGES[Math.min(Math.max(i, 0) + 1, FACTORY_STAGES.length - 1)]!;
}

type Num = number | string | null | undefined;
const n = (v: Num) => Math.round(Number(v) || 0);
export type ProjectArLike = {
  quote_amount: Num;
  discount?: Num;
  deposit_invoice_amount: Num;
  deposit_received_amount: Num;
  final_invoice_amount: Num;
  government_fee: Num;
  other_fee: Num;
  final_received_amount: Num;
  invoice_type?: string | null;
  extra_fees?: unknown;
};

/** 自訂費用項目（每筆案件自行增列，如竣工圖燒錄費、代刻印章）。 */
export type ExtraFee = { label: string; amount: number };

export function extraFees(v: unknown): ExtraFee[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => ({ label: String((x as ExtraFee)?.label ?? "").trim(), amount: Math.round(Number((x as ExtraFee)?.amount) || 0) }))
    .filter((x) => x.label && x.amount !== 0);
}

/** 折扣後報價（未稅）＝報價−折扣，不低於 0。 */
export const netQuote = (r: { quote_amount: Num; discount?: Num }) => Math.max(0, n(r.quote_amount) - n(r.discount));

export const extraFeesTotal = (v: unknown) => extraFees(v).reduce((s, x) => s + x.amount, 0);

export const INVOICE_TYPES = ["開發票", "不開發票"] as const;
export const TAX_RATE = 0.05;
export const issuesInvoice = (t: string | null | undefined) => t !== "不開發票";

/** 開發票：報價未稅外加 5%；不開發票：報價全額。 */
export function contractTotal(quote: Num, type: string | null | undefined): number {
  return issuesInvoice(type) ? Math.round(n(quote) * (1 + TAX_RATE)) : n(quote);
}

/** 訂金發票金額為未稅，外加 5% 營業稅。 */
export function depositTaxSplit(depositInvoice: Num): { base: number; tax: number; total: number } {
  const base = n(depositInvoice);
  const tax = Math.round(base * TAX_RATE);
  return { base, tax, total: base + tax };
}

/** 訂金應收：開發票為未稅訂金＋5%；不開發票為原額。 */
export const depositDue = (depositInvoice: Num, type: string | null | undefined) =>
  issuesInvoice(type) ? depositTaxSplit(depositInvoice).total : n(depositInvoice);

/** 開發票時尾款發票自動補齊＝含稅總額−訂金發票；不開發票為 0。 */
export function autoFinalInvoice(quote: Num, depositInvoice: Num, type: string | null | undefined): number {
  return issuesInvoice(type) ? Math.max(0, contractTotal(quote, type) - depositDue(depositInvoice, type)) : 0;
}

/** 尾款應收＝尾款發票金額＋規費＋其他費用＋自訂費用項目。 */
export function finalDue(r: ProjectArLike): number {
  const fees = n(r.government_fee) + n(r.other_fee) + extraFeesTotal(r.extra_fees);
  if (!issuesInvoice(r.invoice_type)) return netQuote(r) + fees;
  return n(r.final_invoice_amount) + fees;
}

/** 未收餘額＝（訂金發票−訂金收款）＋（尾款應收−尾款收款）。 */
export function projectOutstanding(r: ProjectArLike): number {
  if (!issuesInvoice(r.invoice_type)) return finalDue(r) - n(r.deposit_received_amount) - n(r.final_received_amount);
  return depositDue(r.deposit_invoice_amount, r.invoice_type) - n(r.deposit_received_amount) + finalDue(r) - n(r.final_received_amount);
}

export function projectArStatus(r: ProjectArLike): "未請款" | "簽約金待收" | "尾款待收" | "已收清" {
  const billed = depositDue(r.deposit_invoice_amount, r.invoice_type) + finalDue(r);
  if (billed === 0) return "未請款";
  if (projectOutstanding(r) <= 0) return "已收清";
  if (!issuesInvoice(r.invoice_type)) return n(r.deposit_received_amount) > 0 ? "尾款待收" : "簽約金待收";
  if (n(r.deposit_received_amount) < depositDue(r.deposit_invoice_amount, r.invoice_type)) return "簽約金待收";
  return "尾款待收";
}

const DATE_STAGE: [string, FactoryStage][] = [
  ["approved_date", "核准結案"], ["inspection_date", "現場會勘"], ["bureau_filed_date", "送件工商科"],
  ["env_approved_date", "環保核准"], ["env_filed_date", "送件環保"],
];
/** 依已填日期推進階段：取最後填入日期對應的階段，只往前推不倒退。 */
export function stageFromDates(current: string, dates: Record<string, unknown>): string {
  const hit = DATE_STAGE.find(([k]) => dates[k]);
  if (!hit) return current;
  const ci = FACTORY_STAGES.indexOf(current as FactoryStage);
  return FACTORY_STAGES.indexOf(hit[1]) > ci ? hit[1] : current;
}

/** 年度顧問費統計：以核准結案日期的年度認列（西元年）。 */
export function factoryYearStats<T extends ProjectArLike & { stage: string; approved_date: string | null }>(rows: T[], year: number) {
  const hit = rows.filter((r) => r.stage === "核准結案" && r.approved_date && Number(r.approved_date.slice(0, 4)) === year);
  return {
    count: hit.length,
    fee: hit.reduce((s, r) => s + netQuote(r), 0),
    received: hit.reduce((s, r) => s + n(r.deposit_received_amount) + n(r.final_received_amount), 0),
    outstanding: hit.reduce((s, r) => s + projectOutstanding(r), 0),
  };
}

/** C 代號註銷案：工廠註銷要跑環保、用勤豐單據；公司註銷免跑環保、用事務所請款單與收據。 */
export const CANCEL_KINDS = ["工廠註銷", "公司註銷"] as const;
export type CancelKind = (typeof CANCEL_KINDS)[number];
export const cancelKind = (item: string | null | undefined): CancelKind | null =>
  CANCEL_KINDS.find((k) => (item ?? "").trim() === k) ?? null;
/** 公司註銷的單據抬頭改用事務所。 */
export const usesOfficeDocs = (item: string | null | undefined) => cancelKind(item) === "公司註銷";
export const envModeForCancel = (k: CancelKind) => (k === "工廠註銷" ? "需跑環保" : "免跑環保");
/** C 開頭（不含 CF）為註銷案客戶代碼。 */
export const isCancelCode = (code: string | null | undefined) => /^\s*C(?!F)/i.test(code ?? "");
/** 下一個 C 代號：取 C 後主號最大值 +1，兩位數補零（C01、C02…）。 */
export function nextCancelCode(codes: (string | null | undefined)[]): string {
  let max = 0;
  for (const c of codes) { const m = /^C(\d+)/i.exec((c ?? "").trim()); if (m) max = Math.max(max, Number(m[1])); }
  return `C${String(max + 1).padStart(2, "0")}`;
}
/** 事務所收據項目（公司註銷）：顧問費（折扣後）、規費、其他費用、自訂費用。 */
export function officeReceiptRows(r: ProjectArLike): { label: string; amount: number }[] {
  return [
    { label: "工商代辦費", amount: netQuote(r) },
    { label: "規費", amount: n(r.government_fee) },
    { label: "其他費用", amount: n(r.other_fee) },
    ...extraFees(r.extra_fees),
  ].filter((x) => x.amount);
}

/** 勤豐立帳（開完發票才立帳）：存於 quote_terms.__billing，不需改資料表。 */
export const BILLING_STAGES = ["簽約金", "尾款"] as const;
export type BillingStage = (typeof BILLING_STAGES)[number];
export type BillingEntry = { date: string; invoice_no?: string | undefined; note?: string | undefined };
export type FactoryBilling = Partial<Record<BillingStage, BillingEntry>>;
export function readBilling(terms: unknown): FactoryBilling {
  const b = terms && typeof terms === "object" ? (terms as Record<string, unknown>)["__billing"] : null;
  if (!b || typeof b !== "object") return {};
  const out: FactoryBilling = {};
  for (const s of BILLING_STAGES) {
    const e = (b as Record<string, unknown>)[s] as BillingEntry | undefined;
    if (e && typeof e === "object" && typeof e.date === "string" && e.date) out[s] = { date: e.date, invoice_no: e.invoice_no || undefined, note: e.note || undefined };
  }
  return out;
}
/** 寫回立帳資料，保留其他報價條款設定；entry 為 null 表示取消立帳。 */
export function withBilling(terms: unknown, stage: BillingStage, entry: BillingEntry | null): Record<string, unknown> {
  const base = terms && typeof terms === "object" && !Array.isArray(terms) ? { ...(terms as Record<string, unknown>) } : {};
  const billing: FactoryBilling = { ...readBilling(terms) };
  if (entry) billing[stage] = entry; else delete billing[stage];
  base["__billing"] = billing;
  return base;
}
/** 需要立帳的階段：有簽約金時分簽約金、尾款兩次；否則只立尾款（全額）。 */
export const billingStagesFor = (r: ProjectArLike) =>
  (depositDue(r.deposit_invoice_amount, r.invoice_type) > 0 ? BILLING_STAGES : (["尾款"] as const)) as readonly BillingStage[];
export function billingStatus(r: ProjectArLike & { quote_terms?: unknown }): "未請款" | "簽約金已請款" | "已請款" {
  const b = readBilling(r.quote_terms);
  const need = billingStagesFor(r);
  if (need.every((s) => b[s])) return "已請款";
  return b["簽約金"] ? "簽約金已請款" : "未請款";
}
