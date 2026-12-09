import { addDays, differenceInCalendarDays, format, parseISO, startOfMonth, subMonths } from "date-fns";

/** Invoices due within this many days (and not yet paid) count as "due soon". */
export const DUE_SOON_DAYS = 7;

export type PaymentLike = { amount: number | string; paid_date: string; bank_fee?: number | string | null };
export type InvoiceLike = {
  amount: number | string;
  issue_date: string;
  due_date: string | null;
  payments?: PaymentLike[] | null;
  credit_applied?: number;
  credit_used?: number;
};

export type InvoiceStatus = "paid" | "overdue" | "due_soon" | "partial" | "unpaid";

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  paid: "已收清",
  overdue: "已逾期",
  due_soon: "即將到期",
  partial: "部分收款",
  unpaid: "未收款",
};

export function todayISO(now: Date = new Date()): string {
  return format(now, "yyyy-MM-dd");
}

export function addDaysISO(date: string, days: number): string {
  return format(addDays(parseISO(date), days), "yyyy-MM-dd");
}

export function paidTotal(invoice: InvoiceLike): number {
  return (invoice.payments ?? []).reduce((sum, p) => sum + Number(p.amount), 0);
}

export function outstanding(invoice: InvoiceLike): number {
  return Math.max(0, Number(invoice.amount) - paidTotal(invoice) - (invoice.credit_applied ?? 0));
}

/** 溢收金額：客戶多付的部分（沒有多付為 0）。 */
export function overpaid(invoice: InvoiceLike): number {
  const cash = (invoice.payments ?? []).reduce((sum, payment) => sum + Number(payment.amount) - Number(payment.bank_fee ?? 0), 0);
  return Math.max(0, cash - Number(invoice.amount) - (invoice.credit_used ?? 0));
}

/** Days past the due date (negative = days until due). */
export function daysOverdue(invoice: InvoiceLike, today: string = todayISO()): number | null {
  if (!invoice.due_date) return null;
  return differenceInCalendarDays(parseISO(today), parseISO(invoice.due_date));
}

export function invoiceStatus(invoice: InvoiceLike, today: string = todayISO()): InvoiceStatus {
  if (outstanding(invoice) <= 0) return "paid";
  const late = daysOverdue(invoice, today);
  if (late !== null && late > 0) return "overdue";
  if (late !== null && -late <= DUE_SOON_DAYS) return "due_soon";
  if (paidTotal(invoice) + (invoice.credit_applied ?? 0) > 0) return "partial";
  return "unpaid";
}

export function lastPaidDate(invoice: InvoiceLike): string | null {
  const dates = (invoice.payments ?? []).map((p) => p.paid_date).sort();
  return dates.at(-1) ?? null;
}

export type AgingBucket = "current" | "1-30" | "31-60" | "61-90" | "90+";

export const AGING_LABEL: Record<AgingBucket, string> = {
  current: "未到期",
  "1-30": "逾期 1–30 天",
  "31-60": "逾期 31–60 天",
  "61-90": "逾期 61–90 天",
  "90+": "逾期 90 天以上",
};

export function agingBucket(invoice: InvoiceLike, today: string = todayISO()): AgingBucket {
  const late = daysOverdue(invoice, today);
  if (late === null || late <= 0) return "current";
  if (late <= 30) return "1-30";
  if (late <= 60) return "31-60";
  if (late <= 90) return "61-90";
  return "90+";
}

export function agingSummary(invoices: InvoiceLike[], today: string = todayISO()) {
  const totals: Record<AgingBucket, number> = { current: 0, "1-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
  for (const inv of invoices) {
    const due = outstanding(inv);
    if (due > 0) totals[agingBucket(inv, today)] += due;
  }
  return (Object.keys(totals) as AgingBucket[]).map((bucket) => ({
    bucket,
    label: AGING_LABEL[bucket],
    amount: totals[bucket],
  }));
}

/** Billed (by issue date) and collected (by payment date) per month, oldest first. */
export function monthlySeries(invoices: InvoiceLike[], months = 6, today: string = todayISO()) {
  const base = startOfMonth(parseISO(today));
  const keys = Array.from({ length: months }, (_, i) => format(subMonths(base, months - 1 - i), "yyyy-MM"));
  const rows = new Map(keys.map((k) => [k, { month: k, label: `${Number(k.slice(5))}月`, billed: 0, collected: 0 }]));
  for (const inv of invoices) {
    const b = rows.get(inv.issue_date.slice(0, 7));
    if (b) b.billed += Number(inv.amount);
    for (const p of inv.payments ?? []) {
      const c = rows.get(p.paid_date.slice(0, 7));
      if (c) c.collected += Number(p.amount);
    }
  }
  return keys.map((k) => rows.get(k)!);
}

const twd = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });

export function formatTWD(value: number | string): string {
  return `NT$ ${twd.format(Number(value))}`;
}

/** Show a YYYY-MM-DD date in ROC (民國) form, e.g. 2026-01-15 → 115/1/15. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const [y = 0, m = 0, d = 0] = value.slice(0, 10).split("-").map(Number);
  return `${y - 1911}/${m}/${d}`;
}

export function rocYear(year: number): number {
  return year - 1911;
}

/** Default collection month is this month if odd, otherwise the next odd month. */
export function bookkeepingCollectionMonth(month: number): number {
  return month % 2 === 1 ? month : month + 1;
}

/** Two monthly fees collected in each odd month; no automatic fee for other rows. */
export function bookkeepingPeriodFee(monthlyFee: number | string, month: number): number {
  if (month < 1 || month > 12 || month % 2 === 0) return 0;
  return Math.round(Number(monthlyFee) * 2) || 0;
}

/** 後收：1月收前一年11-12月、3月收1-2月…11月收9-10月。 */
export function suggestPeriod(month: number): string {
  if (month === 1) return "11-12";
  if (month >= 3 && month <= 11 && month % 2 === 1) return `${month - 2}-${month - 1}`;
  return "";
}

/** 請款單期別文字：1月收的11-12月屬前一年度。 */
export function periodText(inv: { period_year: number | null; period_month: number | null; period_label: string | null }): string {
  const y = inv.period_year ? rocYear(inv.period_year) - (inv.period_month === 1 && inv.period_label === "11-12" ? 1 : 0) : null;
  return `${y ? `${y}年` : ""}${inv.period_label ? `${inv.period_label}月` : ""}`;
}

/** 年度收費項目：請款單上標「X年度」而非雙月期別。 */
export const ANNUAL_FEE_KEYS = ["文具", "結算"] as const;
export function isAnnualFee(key: string): boolean {
  return (ANNUAL_FEE_KEYS as readonly string[]).includes(key);
}

/** 年度費用預設所屬年度（民國）：文具費收下一年度、結算費收前一年度（依帳款年度）。 */
export function defaultFeeYear(key: string, periodYear: number | null): number | null {
  if (!periodYear) return null;
  const roc = rocYear(periodYear);
  if (key === "文具") return roc + 1;
  if (key === "結算") return roc - 1;
  return null;
}

/** 年度費用所屬年度：同仁輸入的年度優先，否則用預設。 */
export function feeYear(inv: { period_year: number | null; item_years?: unknown }, key: string): number | null {
  const saved = Number((inv.item_years as Record<string, unknown> | null | undefined)?.[key]);
  return saved > 0 ? saved : defaultFeeYear(key, inv.period_year);
}

/** 請款單項目前綴：記帳費帶雙月期別、文具/結算帶「X年度」、其他費用不帶。 */
export function statementItemPrefix(inv: { period_year: number | null; period_month: number | null; period_label: string | null; item_years?: unknown }, key: string): string {
  if (isAnnualFee(key)) { const y = feeYear(inv, key); return y ? `${y}年度` : ""; }
  if (key === "記帳費") return periodText(inv);
  const m = taxItemMonths(inv.item_years)[key];
  return m ? `${m}月` : "";
}

/** 停業客戶：記帳費、文具費、結算費一律為 0。 */
export function isSuspended(billingType?: string | null): boolean {
  const t = billingType?.trim() ?? "";
  return t.startsWith("停業") || t === "註銷";
}

export function scheduledCustomerFees(customer: { billing_type?: string | null; bookkeeping_fee: number | string; stationery_fee: number | string; settlement_fee: number | string }, month: number, mode: "batch" | "individual" = "batch"): FeeItems {
  if (isSuspended(customer.billing_type) || customer.billing_type?.trim() === "不收費") return { 記帳費: 0, 文具: 0, 結算: 0 };
  // 年收／半年收：逐筆新增時記帳費與文具、結算一起帶入（不限月份）；一鍵立帳完全排除。
  if (customer.billing_type === "年收" || customer.billing_type === "半年收") {
    if (mode === "batch") return { 記帳費: 0, 文具: 0, 結算: 0 };
    const fee = Number(customer.bookkeeping_fee) || 0;
    return {
      記帳費: Math.round(customer.billing_type === "半年收" ? fee * 6 : fee),
      文具: Number(customer.stationery_fee) || 0,
      結算: Number(customer.settlement_fee) || 0,
    };
  }
  return {
    記帳費: customer.billing_type === "年收" ? (mode === "individual" ? Math.round(Number(customer.bookkeeping_fee)) || 0 : 0)
      : customer.billing_type === "半年收" ? (mode === "individual" ? Math.round((Number(customer.bookkeeping_fee) || 0) * 6) : 0)
      : bookkeepingPeriodFee(customer.bookkeeping_fee, month),
    文具: month === 11 ? Number(customer.stationery_fee) || 0 : 0,
    結算: month === 1 ? Number(customer.settlement_fee) || 0 : 0,
  };
}

/** Refresh automatic defaults while preserving manually changed amounts. */
export function applyScheduledFees(items: Record<string, string>, previous: FeeItems, next: FeeItems): Record<string, string> {
  const result = { ...items };
  for (const key of Object.keys(next)) {
    if (!items[key] || Number(items[key]) === Number(previous[key] ?? 0)) {
      result[key] = next[key] ? String(next[key]) : "";
    }
  }
  return result;
}

/** Fee line items, in the order the user specified. */
export const FEE_ITEMS = [
  "記帳費",
  "營業稅",
  "發票",
  "工商",
  "印章",
  "租金扣繳",
  "租金2代",
  "薪資扣繳",
  "2代A-B",
  "勞務扣繳",
  "個人2代",
  "2代-4X獎金",
  "其他扣繳",
  "印花稅",
  "財稅簽證",
  "營所稅",
  "未加徵",
  "年度加收",
  "暫繳",
  "股利2代",
  "文具",
  "結算",
  "22-1申報",
  "前期餘額",
] as const;
export type FeeItem = (typeof FEE_ITEMS)[number];
export type FeeItems = Partial<Record<string, number>>;

export const PAYMENT_METHODS = ["匯款", "現金", "支票", "代墊"] as const;
export const BILLING_TYPES = ["期收", "半年收", "年收", "不收費", "停業", "註銷"] as const;

/** 應收帳款 for a billing row = sum of its fee items. */
export function itemsTotal(items: FeeItems | null | undefined): number {
  return Object.values(items ?? {}).reduce<number>((sum, v) => sum + (Number(v) || 0), 0);
}

/** Repeated tax rows keep a stable item key; their editable note lives in item_years metadata. */
export function taxBaseItem(key: string): string {
  return key.replace(/::\d+$/, "");
}

/** Non-zero fee items in ledger order, including repeated withholding/NHI rows. */
export function itemEntries(items: FeeItems | null | undefined): { name: string; amount: number }[] {
  const src = items ?? {};
  const known = FEE_ITEMS.flatMap((base) => Object.keys(src)
    .filter((k) => taxBaseItem(k) === base && Number(src[k]))
    .sort((a, b) => a.localeCompare(b, "zh-Hant", { numeric: true }))
    .map((k) => ({ name: k, amount: Number(src[k]) })));
  const extra = Object.keys(src)
    .filter((k) => !(FEE_ITEMS as readonly string[]).includes(taxBaseItem(k)) && Number(src[k]))
    .map((k) => ({ name: k, amount: Number(src[k]) }));
  return [...known, ...extra];
}

/** 自訂「其他」項目的鍵值前綴：items 裡存成「其他：說明」。 */
export const OTHER_PREFIX = "其他：";

export function isOtherKey(key: string): boolean {
  return key.startsWith(OTHER_PREFIX);
}

/** 自訂項目的說明文字（去掉「其他：」前綴）。 */
export function otherLabel(key: string): string {
  return isOtherKey(key) ? key.slice(OTHER_PREFIX.length) : key;
}

export function otherKey(label: string): string {
  return `${OTHER_PREFIX}${label.trim()}`;
}

/** 已存的自訂「其他」項目（說明 + 金額字串，供表單編輯）。 */
export function otherEntries(items: FeeItems | null | undefined): { key: string; label: string; amount: string }[] {
  return Object.entries(items ?? {})
    .filter(([k, v]) => isOtherKey(k) && Number(v))
    .map(([k, v]) => ({ key: k, label: otherLabel(k), amount: String(v) }));
}

/** 把表單的自訂「其他」列併入費用項目：說明空白或金額為 0 的列不存。 */
export function withOtherItems(items: FeeItems, others: { label: string; amount: string }[]): FeeItems {
  const base = Object.fromEntries(Object.entries(items).filter(([k]) => !isOtherKey(k)));
  for (const o of others) {
    const label = o.label.trim();
    const amount = Math.round(Number(o.amount) || 0);
    if (label && amount !== 0) base[otherKey(label)] = amount;
  }
  return base;
}

/** Label for 月份: 0 or null means 前期 (carried from last year). */
export function periodMonthLabel(month: number | null | undefined): string {
  return !month ? "前期" : `${month}月`;
}

const periodCollator = new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" });

export type PeriodSortable = {
  period_year: number | null;
  period_month: number | null;
  period_label: string | null;
};

/** 期間先后：年 → 月（前期排在該年 1 月之前）→ 期別。 */
export function comparePeriod(a: PeriodSortable, b: PeriodSortable): number {
  const byYear = (a.period_year ?? 0) - (b.period_year ?? 0);
  if (byYear !== 0) return byYear;
  const byMonth = (a.period_month ?? 0) - (b.period_month ?? 0);
  if (byMonth !== 0) return byMonth;
  return periodCollator.compare(a.period_label ?? "", b.period_label ?? "");
}

export type SortDirection = "asc" | "desc";

/** 依月份/期別排序（回傳新陣列，不影響原本順序）。 */
export function sortByPeriod<T extends PeriodSortable>(rows: readonly T[], direction: SortDirection = "asc"): T[] {
  const dir = direction === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => dir * comparePeriod(a, b));
}

/** Tax categories shown on the 稅額明細 page, each grouping fee items. */
export const TAX_GROUPS = [
  { key: "vat", label: "營業稅", items: ["營業稅"] },
  { key: "income", label: "營所稅", items: ["營所稅", "未加徵"] },
  { key: "provisional", label: "暫繳稅額", items: ["暫繳"] },
  { key: "withholding", label: "扣繳稅額", items: ["租金扣繳", "薪資扣繳", "勞務扣繳", "其他扣繳"] },
  { key: "nhi", label: "二代健保", items: ["2代A-B", "2代-4X獎金", "租金2代", "個人2代"] },
  { key: "dividend", label: "股利二代", items: ["股利2代"] },
] as const;

export type TaxLine = { group: string; item: string; amount: number };

/** Non-zero tax lines of one billing row, in TAX_GROUPS order. */
export function taxLines(items: FeeItems | null | undefined): TaxLine[] {
  const entries = itemEntries(items);
  return TAX_GROUPS.flatMap((g) =>
    entries.filter((line) => (g.items as readonly string[]).includes(taxBaseItem(line.name)))
      .map((line) => ({ group: g.label, item: line.name, amount: line.amount })),
  );
}

/** 所有扣繳及二代（含公司 A-B、股利二代）均依各自月份拆月。 */
export const MONTHLY_TAX_ITEMS: readonly string[] = ["租金扣繳", "薪資扣繳", "勞務扣繳", "其他扣繳", "2代A-B", "2代-4X獎金", "租金2代", "個人2代", "股利2代"];

/** 期別文字解析為月份：「11-12」→[11,12]，「11」或「11月」→[11]，無法判斷→null。 */
export function periodMonths(label: string | null | undefined): number[] | null {
  const t = (label ?? "").replace(/月/g, "").trim();
  const r = t.match(/^(\d{1,2})\s*[-~～－]\s*(\d{1,2})$/);
  if (r) return [Number(r[1]), Number(r[2])];
  const one = t.match(/^(\d{1,2})$/);
  return one ? [Number(one[1])] : null;
}

export type SplitTaxLine = TaxLine & { key: string; half: 0 | 1 | 2; months: number[] | null };

/** Independent tax months share the existing JSON metadata envelope, never fee amounts. */
export function taxItemMonths(metadata: unknown): Record<string, string> {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  const saved = (metadata as Record<string, unknown>)["__tax_months"];
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
  return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

export function parseTaxMonths(value: string): number[] | null {
  const months = periodMonths(value);
  if (!months || months.some((m) => m < 1 || m > 12)) return null;
  if (months.length === 2 && months[1] !== ((months[0] ?? 0) % 12) + 1) return null;
  return months;
}

export function taxItemNotes(metadata: unknown): Record<string, string> {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  const saved = (metadata as Record<string, unknown>)["__tax_notes"];
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
  return Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

export function withTaxItemMonths(years: Record<string, number>, months: Record<string, string>, items: FeeItems, notes: Record<string, string> = {}): Record<string, number | Record<string, string>> {
  const saved = Object.fromEntries(Object.entries(months).filter(([key, value]) => Number(items[key]) && value.trim()).map(([key, value]) => {
    const parsed = parseTaxMonths(value);
    if (!parsed) throw new Error("稅款月份請填1至12月的單月或連續雙月，例如11或11-12");
    return [key, parsed.join("-")];
  }));
  const savedNotes = Object.fromEntries(Object.entries(notes).filter(([key, value]) => Number(items[key]) && value.trim()).map(([key, value]) => [key, value.trim()]));
  return {
    ...years,
    ...(Object.keys(saved).length ? { __tax_months: saved } : {}),
    ...(Object.keys(savedNotes).length ? { __tax_notes: savedNotes } : {}),
  };
}

/** 拆分後的稅額列：扣繳／二代按月繳納、一次請兩個月，歸屬月份為開立月與次月（9月收＝9、10月；11月收＝11、12月）；
 * 期別只打一個月（一次只收一個月的客戶）時不拆，整筆歸該月。key 為勾選紀錄鍵（拆分列為「項目#1」「項目#2」），奇數金額多的 1 元放第1個月。 */
export function splitTaxLines(items: FeeItems | null | undefined, periodLabel?: string | null, periodMonth?: number | null, metadata?: unknown): SplitTaxLine[] {
  const labelMonths = periodMonths(periodLabel);
  const billMonths = periodMonth ? [periodMonth, (periodMonth % 12) + 1] : null;
  const overrides = taxItemMonths(metadata);
  return taxLines(items).flatMap((l): SplitTaxLine[] => {
    const explicit = parseTaxMonths(overrides[l.item] ?? "");
    if (!MONTHLY_TAX_ITEMS.includes(taxBaseItem(l.item))) return [{ ...l, key: l.item, half: 0, months: explicit ?? labelMonths }];
    const months = explicit ?? (labelMonths?.length === 1 ? labelMonths : billMonths ?? labelMonths);
    if (!months || months.length === 1) return [{ ...l, key: l.item, half: 0, months }];
    const first = Math.ceil(l.amount / 2);
    return [
      { ...l, amount: first, key: `${l.item}#1`, half: 1, months: months?.[0] ? [months[0]] : null },
      { ...l, amount: l.amount - first, key: `${l.item}#2`, half: 2, months: months?.[1] ? [months[1]] : null },
    ];
  });
}

/** Per-group totals with the paid portion. */
export function taxSummary(lines: (TaxLine & { paid: boolean })[]) {
  return TAX_GROUPS.map((g) => {
    const rows = lines.filter((l) => l.group === g.label);
    const total = rows.reduce((s, l) => s + l.amount, 0);
    const paid = rows.filter((l) => l.paid).reduce((s, l) => s + l.amount, 0);
    return { label: g.label, total, paid, unpaid: total - paid };
  });
}

/** 營業稅計算：溢付扣本期退稅後才留抵；預覽夾限退稅，儲存前另檢查上限。 */
export function vatDue(output: number, input: number, priorCredit: number, refund = 0): { due: number; carry: number } {
  const net = Math.round((output || 0) - (input || 0) - (priorCredit || 0));
  const surplus = Math.max(0, -net);
  const appliedRefund = Number.isFinite(refund) ? Math.min(surplus, Math.max(0, Math.round(refund))) : 0;
  return { due: Math.max(0, net), carry: surplus - appliedRefund };
}

export function vatRefundError(output: number, input: number, priorCredit: number, refund: number): string | null {
  if (!Number.isFinite(refund) || refund < 0 || !Number.isInteger(refund)) return "本期退稅請填0或正整數金額";
  if (refund > vatDue(output, input, priorCredit).carry) return "本期退稅不能超過溢付稅額";
  return null;
}

type VatLike = PeriodSortable & { id: string; customer_id: string; vat_output?: number | string | null; vat_input?: number | string | null; vat_prior_credit?: number | string | null; vat_refund?: number | string | null };

/** 上期留抵：同客戶、期別早於本期的最近一筆有營業稅資料帳款之本期留抵。 */
export function priorVatCredit(current: PeriodSortable & { customer_id: string; id?: string }, invoices: VatLike[]): number {
  const prev = invoices
    .filter((i) => i.customer_id === current.customer_id && i.id !== current.id && i.vat_output != null && comparePeriod(i, current) < 0)
    .sort((a, b) => comparePeriod(b, a))[0];
  if (!prev) return 0;
  return vatDue(Number(prev.vat_output), Number(prev.vat_input ?? 0), Number(prev.vat_prior_credit ?? 0), Number(prev.vat_refund ?? 0)).carry;
}

/** 扣匯費沖銷：實收＋匯費＝沖銷金額（payments.amount 存沖銷金額）。 */
export function paymentOffset(received: number, bankFee: number): number {
  return Math.round(Math.max(0, received) + Math.max(0, bankFee));
}
/** 銀行實際入帳金額。 */
export function receivedAmount(p: { amount: number | string; bank_fee?: number | string | null }): number {
  return Number(p.amount) - Number(p.bank_fee ?? 0);
}

/** 最新一期（期別年＋月）的開立總額、已收金額與收款比例。 */
export function latestPeriodProgress<T extends { period_year: number | null; period_month: number | null; period_label: string | null; amount: number | string; payments: { amount: number | string }[] }>(invoices: T[]) {
  const keyed = invoices.filter((i) => i.period_year && i.period_month);
  if (keyed.length === 0) return null;
  const key = (i: T) => i.period_year! * 100 + i.period_month!;
  const latest = Math.max(...keyed.map(key));
  const rows = keyed.filter((i) => key(i) === latest);
  const billed = rows.reduce((s, i) => s + Number(i.amount), 0);
  const collected = rows.reduce((s, i) => s + Math.min(Number(i.amount), i.payments.reduce((a, p) => a + Number(p.amount), 0)), 0);
  return { label: periodText(rows[0]!), count: rows.length, billed, collected, open: billed - collected, percent: billed > 0 ? Math.round((collected / billed) * 100) : 0 };
}

/** 稅額明細「申報繳款月」：營所稅 5月、暫繳 9月；其他依所屬最後月份的次月（1月收的11-12月屬前一年度）。 */
export function taxDueMonth(
  inv: { period_year: number | null; period_month: number | null },
  line: { group: string; months: number[] | null },
): { year: number; month: number } {
  const py = inv.period_year ?? 0;
  if (line.group === "營所稅") return { year: py, month: 5 };
  if (line.group === "暫繳稅額") return { year: py, month: 9 };
  const last = line.months?.[line.months.length - 1];
  if (!last) return { year: py, month: inv.period_month ?? 1 };
  const y = py - (inv.period_month === 1 && last >= 11 ? 1 : 0);
  return last === 12 ? { year: y + 1, month: 1 } : { year: y, month: last + 1 };
}
