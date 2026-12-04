import { describe, expect, it } from "vitest";
import { officeReceiptItems, receiptTotal } from "./office-receipt";

describe("office receipt fees", () => {
  it("excludes government fees without modifying the ledger", () => {
    const items = { 工商: 5000, "其他：代墊規費": 1200 };
    expect(officeReceiptItems(items)).toEqual([{ name: "工商", amount: 5000 }]);
    expect(items["其他：代墊規費"]).toBe(1200);
  });
  it("excludes stamp carving including custom items", () => {
    expect(officeReceiptItems({ 工商: 5000, 印章: 600, "其他：代刻印章": 800 })).toEqual([{ name: "工商", amount: 5000 }]);
  });
  it("retains stationery and bookkeeping deductions such as BH27", () => {
    const rows = officeReceiptItems({ 記帳費: 2000, 文具: 1000, "其他：文具減項": -500 });
    expect(rows).toContainEqual({ name: "其他：文具減項", amount: -500 });
    expect(receiptTotal(rows.map((row) => ({ label: row.name, amount: row.amount })))).toBe(2500);
  });
  it("excludes collected taxes", () => {
    expect(officeReceiptItems({ 記帳費: 2000, 租金扣繳: 1000, "2代A-B": 844, 營業稅: 300 })).toEqual([{ name: "記帳費", amount: 2000 }]);
  });
  it("recalculates edited amounts including negative adjustments", () => {
    expect(receiptTotal([{ label: "記帳費", amount: 3000 }, { label: "文具減項", amount: -500 }])).toBe(2500);
  });
});