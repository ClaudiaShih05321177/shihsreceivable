import { filingExtraFees, type FilingFeeLike } from "./filings";
import { filingReceiptAmount } from "./filing-receipt";

export function filingQuoteRows(filing: FilingFeeLike) {
  return [
    { label: "工商代辦費", amount: filingReceiptAmount({ service_fee: filing.service_fee ?? 0 }) },
    { label: "代墊規費", amount: Number(filing.advance_fee) || 0 },
    ...filingExtraFees(filing.extra_fees),
    { label: "代刻印章", amount: Number(filing.stamp_fee) || 0 },
  ].filter((row) => row.amount !== 0);
}

export function quoteAmount(value: string): number {
  const number = Number(value.replaceAll(",", ""));
  return Number.isFinite(number) ? Math.round(number) : 0;
}

export function quoteTotal(rows: { value: string }[]): number {
  return rows.reduce((total, row) => total + quoteAmount(row.value), 0);
}