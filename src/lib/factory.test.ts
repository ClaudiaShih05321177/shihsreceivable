import { describe, expect, it } from "vitest";
import { depositTaxSplit, factoryInitialStage, finalDue, nextFactoryStage, projectArStatus, projectOutstanding } from "./factory";

describe("訂金稅金拆分", () => {
  it("訂金未稅 30,000 外加稅 1,500＝含稅 31,500", () => {
    expect(depositTaxSplit(30000)).toEqual({ base: 30000, tax: 1500, total: 31500 });
  });
  it("空白或 0 回傳 0", () => {
    expect(depositTaxSplit(null)).toEqual({ base: 0, tax: 0, total: 0 });
  });
});

const ar = { quote_amount: 100000, deposit_invoice_amount: 30000, deposit_received_amount: 0, final_invoice_amount: 70000, government_fee: 3000, other_fee: 2000, final_received_amount: 0 };

describe("工廠登記流程", () => {
  it("免跑環保或客戶自辦環保直接從送件工商科開始", () => {
    expect(factoryInitialStage("需跑環保")).toBe("送件環保");
    expect(factoryInitialStage("免跑環保")).toBe("送件工商科");
    expect(factoryInitialStage("客戶自辦環保")).toBe("送件工商科");
  });
  it("現場會勘可略過直接核准結案", () => {
    expect(nextFactoryStage("送件工商科")).toBe("現場會勘");
    expect(nextFactoryStage("送件工商科", true)).toBe("核准結案");
    expect(nextFactoryStage("環保核准")).toBe("送件工商科");
  });
});

describe("專案應收帳款", () => {
  it("尾款應收＝尾款發票＋規費＋其他費用", () => {
    expect(finalDue(ar)).toBe(75000);
  });
  it("未收餘額與狀態（訂金含稅 31,500）", () => {
    expect(projectOutstanding(ar)).toBe(106500);
    expect(projectArStatus(ar)).toBe("簽約金待收");
    expect(projectArStatus({ ...ar, deposit_received_amount: 30000 })).toBe("簽約金待收");
    expect(projectArStatus({ ...ar, deposit_received_amount: 31500 })).toBe("尾款待收");
    expect(projectArStatus({ ...ar, deposit_received_amount: 31500, final_received_amount: 75000 })).toBe("已收清");
  });
});

import { autoFinalInvoice as afi, contractTotal as ct, finalDue as fd, projectOutstanding as po } from "./factory";
describe("發票類型", () => {
  const base = { quote_amount: 100000, deposit_invoice_amount: 0, deposit_received_amount: 0, final_invoice_amount: 0, government_fee: 3000, other_fee: 2000, final_received_amount: 0 };
  it("開發票報價外加5%", () => expect(ct(100000, "開發票")).toBe(105000));
  it("尾款發票＝含稅總額−含稅訂金", () => expect(afi(100000, 30000, "開發票")).toBe(73500));
  it("不開發票全額列入尾款應收", () => {
    const r = { ...base, invoice_type: "不開發票", deposit_received_amount: 40000 };
    expect(fd(r)).toBe(105000);
    expect(po(r)).toBe(65000);
  });
});

import { extraFeesTotal } from "./factory";
import { quoteSummary } from "./factory-docs";
describe("自訂費用項目", () => {
  const r = { quote_amount: 100000, deposit_invoice_amount: 0, deposit_received_amount: 0, final_invoice_amount: 105000, government_fee: 3000, other_fee: 0, final_received_amount: 0, invoice_type: "開發票", extra_fees: [{ label: "竣工圖燒錄費", amount: 1500 }, { label: "", amount: 99 }, { label: "代刻印章", amount: 500 }] };
  it("只計有名稱的項目", () => expect(extraFeesTotal(r.extra_fees)).toBe(2000));
  it("尾款應收含自訂費用", () => expect(finalDue(r)).toBe(105000 + 3000 + 2000));
  it("報價單逐筆列出並保留規費", () => {
    const s = quoteSummary(r);
    expect(s.lines.map((l) => l.label)).toEqual(["營業稅(5%)", "規費(收據)", "竣工圖燒錄費", "代刻印章"]);
    expect(s.total).toBe(110000);
  });
});

import { invoiceSummary } from "./factory-docs";
describe("訂金請款單", () => {
  const r = { quote_amount: 60000, deposit_invoice_amount: 30000, deposit_received_amount: 0, final_invoice_amount: 31500, government_fee: 0, other_fee: 0, final_received_amount: 0, invoice_type: "開發票" };
  it("訂金未稅 30,000＋稅 1,500＝31,500", () => {
    const s = invoiceSummary(r, "訂金");
    expect(s.consulting).toBe(30000);
    expect(s.total).toBe(31500);
  });
  it("尾款扣含稅簽約金", () => expect(invoiceSummary(r, "尾款").total).toBe(31500));
});

import { stageFromDates } from "./factory";
describe("stageFromDates", () => {
  it("環保核准日期填入後進到環保核准", () => expect(stageFromDates("送件環保", { env_approved_date: "2026-11-01" })).toBe("環保核准"));
  it("不倒退", () => expect(stageFromDates("送件工商科", { env_approved_date: "2026-11-01" })).toBe("送件工商科"));
  it("核准結案日期優先", () => expect(stageFromDates("送件環保", { env_filed_date: "x", approved_date: "y" })).toBe("核准結案"));
});

import { envOnly, needsEnv as ne, factoryInitialStage as fis, nextFactoryStage as nfs } from "./factory";
describe("只跑環保", () => {
  it("從送件環保開始", () => expect(fis("只跑環保")).toBe("送件環保"));
  it("需填環保日期", () => expect(ne("只跑環保")).toBe(true));
  it("環保核准後直接核准結案", () => expect(nfs("環保核准", false, "只跑環保")).toBe("核准結案"));
  it("一般需跑環保仍送工商科", () => expect(nfs("環保核准", false, "需跑環保")).toBe("送件工商科"));
  it("envOnly 判斷", () => expect(envOnly("免跑環保")).toBe(false));
});

import { factoryYearStats } from "./factory";
describe("factoryYearStats", () => {
  const base = { quote_amount: 100000, discount: 0, deposit_invoice_amount: 0, deposit_received_amount: 0, final_invoice_amount: 0, government_fee: 0, other_fee: 0, final_received_amount: 0, invoice_type: "不開發票" };
  const rows = [
    { ...base, stage: "核准結案", approved_date: "2026-03-01" },
    { ...base, stage: "核准結案", approved_date: "2025-12-31" },
    { ...base, stage: "送件環保", approved_date: null },
  ];
  it("只算結案日期在該年度的案件", () => {
    const s = factoryYearStats(rows, 2026);
    expect(s.count).toBe(1);
    expect(s.fee).toBe(100000);
  });
});

import { cancelKind, envModeForCancel, isCancelCode, nextCancelCode, officeReceiptRows, usesOfficeDocs } from "./factory";
describe("C 代號註銷案", () => {
  it("工廠註銷跑環保用勤豐單據，公司註銷免環保用事務所單據", () => {
    expect(envModeForCancel("工廠註銷")).toBe("需跑環保");
    expect(envModeForCancel("公司註銷")).toBe("免跑環保");
    expect(usesOfficeDocs("公司註銷")).toBe(true);
    expect(usesOfficeDocs("工廠註銷")).toBe(false);
    expect(cancelKind("工廠登記")).toBeNull();
  });
  it("C 代號與 CF 分開，下一號從 C01 起", () => {
    expect(isCancelCode("C03")).toBe(true);
    expect(isCancelCode("CF571")).toBe(false);
    expect(nextCancelCode(["CF712", "C02", "C09"])).toBe("C10");
    expect(nextCancelCode(["CF712"])).toBe("C01");
  });
  it("事務所收據列出折扣後代辦費與規費", () => {
    const r = { quote_amount: 10000, discount: 1000, deposit_invoice_amount: 0, deposit_received_amount: 0, final_invoice_amount: 0, government_fee: 300, other_fee: 0, final_received_amount: 0, extra_fees: [] };
    expect(officeReceiptRows(r)).toEqual([{ label: "工商代辦費", amount: 9000 }, { label: "規費", amount: 300 }]);
  });
});

import { billingStatus, readBilling, withBilling } from "./factory";
describe("勤豐立帳", () => {
  const base = { quote_amount: 100000, deposit_invoice_amount: 50000, deposit_received_amount: 0, final_invoice_amount: 55000, government_fee: 0, other_fee: 0, final_received_amount: 0, invoice_type: "開發票" };
  it("沒立帳是未請款；只立簽約金是簽約金已請款；兩段都立才是已請款", () => {
    expect(billingStatus({ ...base, quote_terms: {} })).toBe("未請款");
    const t1 = withBilling({}, "簽約金", { date: "2026-11-30", invoice_no: "AB12345678" });
    expect(billingStatus({ ...base, quote_terms: t1 })).toBe("簽約金已請款");
    expect(billingStatus({ ...base, quote_terms: withBilling(t1, "尾款", { date: "2026-12-05" }) })).toBe("已請款");
  });
  it("沒有簽約金的案件只要立尾款就是已請款", () => {
    expect(billingStatus({ ...base, deposit_invoice_amount: 0, quote_terms: withBilling({}, "尾款", { date: "2026-11-30" }) })).toBe("已請款");
  });
  it("立帳保留報價條款設定，取消立帳會移除", () => {
    const t = withBilling({ park: true }, "尾款", { date: "2026-11-30" });
    expect(t["park"]).toBe(true);
    expect(readBilling(withBilling(t, "尾款", null))).toEqual({});
  });
});
