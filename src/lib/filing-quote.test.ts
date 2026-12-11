import { describe, expect, it } from "vitest";
import { filingQuoteRows, quoteAmount, quoteTotal } from "./filing-quote";

describe("工商報價單", () => {
  it("帶入代辦費、規費、印章與其他項目，保留原案件", () => {
    const filing = { service_fee: 8000, advance_fee: 1000, stamp_fee: 500, extra_fees: [{ label: "申請費", amount: 200 }] };
    expect(filingQuoteRows(filing)).toEqual([
      { label: "工商代辦費", amount: 8000 }, { label: "代墊規費", amount: 1000 },
      { label: "申請費", amount: 200 }, { label: "代刻印章", amount: 500 },
    ]);
    expect(filing.service_fee).toBe(8000);
  });
  it("增刪項目及修改金額後重算合計", () => {
    const rows = [{ value: "8,000" }, { value: "1000" }];
    expect(quoteTotal(rows)).toBe(9000);
    rows[0] = { value: "6000" };
    rows.push({ value: "500" });
    expect(quoteTotal(rows)).toBe(7500);
    rows.splice(1, 1);
    expect(quoteTotal(rows)).toBe(6500);
  });
  it("空白及無效金額不產生非數字合計，減項可計算", () => {
    expect(quoteAmount("abc")).toBe(0);
    expect(quoteTotal([{ value: "" }, { value: "8000" }, { value: "-500" }])).toBe(7500);
  });
});