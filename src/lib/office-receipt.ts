import { itemEntries, taxLines, type FeeItems } from "./receivables";

/** Receipt-only selection; never alters ledger items or excludes negative fee adjustments. */
export function officeReceiptItems(items: FeeItems | null | undefined) {
  const taxKeys = new Set(taxLines(items).map((line) => line.item));
  return itemEntries(items).filter(({ name }) =>
    !taxKeys.has(name) && !/規費|印章|營業稅|印花稅|暫繳|未加徵|前期餘額|上期餘額/.test(name));
}

export type ReceiptRow = { label: string; amount: number };
export const receiptTotal = (rows: readonly ReceiptRow[]) => rows.reduce((total, row) => total + row.amount, 0);