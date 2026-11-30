import { useState } from "react";
import { RocDateInput } from "@/components/ar/roc-date-input";
import { OFFICE } from "@/lib/billing";
import { formatDate, formatTWD } from "@/lib/receivables";

const receiptSeal = { url: "/seals/receipt-seal-transparent.png" };

/** 事務所收據：一張 A4 上下兩聯（客戶收執聯／事務所存查聯），第一聯填的統編與日期同步到第二聯。 */
export function OfficeReceipt({ customerName, defaultTaxId, caseLabel, rows }: { customerName: string; defaultTaxId: string; caseLabel: string; rows: { label: string; amount: number }[] }) {
  const [date, setDate] = useState("");
  const [taxId, setTaxId] = useState(defaultTaxId);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const copy = (label: string, editable: boolean) => <section aria-label={label} className="flex flex-col px-6 py-5 sm:px-10 print:h-[138mm] print:px-8 print:py-4">
    <header className="relative text-center">
      <span className="absolute right-0 top-0 rounded border border-foreground px-2 text-sm">{label}</span>
      <h1 className="font-serif text-xl font-bold">{OFFICE.name}</h1>
      <p className="mt-1 text-sm">統一編號：{OFFICE.taxId}　地址：{OFFICE.address}　{OFFICE.phone}</p>
      <h2 className="my-3 text-2xl font-bold tracking-[0.5em]">收據</h2>
    </header>
    <div className="grid gap-1 border-y border-foreground py-2 sm:grid-cols-2">
      <p className="break-words sm:col-span-2">客戶名稱：{customerName}</p>
      {editable
        ? <div className="flex items-center gap-2"><label htmlFor="receipt-tax">統一編號：</label><input id="receipt-tax" value={taxId} onChange={(e) => setTaxId(e.target.value)} className="w-40 rounded bg-transparent px-1 outline-hidden hover:bg-muted focus:ring-1 focus:ring-ring print:hover:bg-transparent print:ring-0" /></div>
        : <p>統一編號：{taxId}</p>}
      {editable
        ? <div className="flex items-center gap-2"><label htmlFor="receipt-date">收據日期：</label><RocDateInput id="receipt-date" value={date} onChange={setDate} className="h-8 w-36 border-0 bg-transparent shadow-none print:p-0" /></div>
        : <p>收據日期：{date ? formatDate(date) : ""}</p>}
      <p className="sm:col-span-2">案件類型：{caseLabel}</p>
    </div>
    <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
      <table className="w-full text-left">
        <thead><tr className="border-b border-border"><th className="py-1 font-medium">項目</th><th className="py-1 text-right font-medium">金額</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={`${r.label}-${i}`}><td className="py-1">{r.label}</td><td className="py-1 text-right font-mono">{formatTWD(r.amount)}</td></tr>)}</tbody>
        <tfoot><tr className="border-t border-foreground text-lg font-bold"><td className="py-1">合計</td><td className="py-1 text-right font-mono">{formatTWD(total)}</td></tr></tfoot>
      </table>
      <div className="flex flex-col items-center"><span className="self-start text-sm">收款章：</span><img src={receiptSeal.url} alt="事務所收據章" style={{ width: "4.43cm", height: "auto", maxWidth: "none", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }} className="mt-1 object-contain" /></div>
    </div>
  </section>;
  return <article className="mx-auto max-w-[720px] bg-card text-base leading-7 shadow print:max-w-none print:shadow-none">
    {copy("第一聯　客戶收執聯", true)}
    <div className="relative border-t border-dashed border-muted-foreground"><span className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">✂ 裁切線</span></div>
    {copy("第二聯　事務所存查聯", false)}
  </article>;
}
