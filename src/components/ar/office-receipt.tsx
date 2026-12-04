import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { receiptTotal } from "@/lib/office-receipt";
import { RocDateInput } from "@/components/ar/roc-date-input";
import { OFFICE } from "@/lib/billing";
import { formatDate, formatTWD } from "@/lib/receivables";

/** 事務所收據：一張 A4 上下兩聯（客戶收執聯／事務所存查聯），第一聯填的統編與日期同步到第二聯。 */
export function OfficeReceipt({ customerName, defaultTaxId, rows }: { customerName: string; defaultTaxId: string; rows: { label: string; amount: number }[] }) {
  const [date, setDate] = useState("");
  const [taxId, setTaxId] = useState(defaultTaxId);
  const [name, setName] = useState(customerName);
  const [editedRows, setEditedRows] = useState(() => rows.map((row, id) => ({ ...row, id, value: String(row.amount) })));
  const [nextId, setNextId] = useState(rows.length);
  const total = receiptTotal(editedRows);
  const copy = (label: string, editable: boolean) => <section aria-label={label} className="flex flex-col px-6 py-5 sm:px-10 print:h-[138mm] print:px-8 print:py-4">
    <header className="relative text-center">
      <span className="mb-2 inline-block rounded border border-foreground px-2 text-sm sm:absolute sm:right-0 sm:top-0 print:absolute print:right-0 print:top-0">{label}</span>
      <h1 className="font-serif text-xl font-bold sm:pt-7 print:pt-7">{OFFICE.name}</h1>
      <p className="mt-1 text-sm">統一編號：{OFFICE.taxId}　地址：{OFFICE.address}　{OFFICE.phone}</p>
      <h2 className="my-3 text-2xl font-bold tracking-[0.5em]">收據</h2>
    </header>
    <div className="grid gap-1 border-y border-foreground py-2 sm:grid-cols-2">
      <div className="flex min-w-0 items-center gap-2 sm:col-span-2"><span className="shrink-0">客戶名稱：</span>{editable ? <><Input aria-label="收據客戶名稱" value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 print:hidden" /><span className="hidden break-words print:block">{name}</span></> : <span className="break-words">{name}</span>}</div>
      {editable
        ? <div className="flex items-center gap-2"><label htmlFor="receipt-tax">統一編號：</label><input id="receipt-tax" value={taxId} onChange={(e) => setTaxId(e.target.value)} className="w-40 rounded bg-transparent px-1 outline-hidden hover:bg-muted focus:ring-1 focus:ring-ring print:hover:bg-transparent print:ring-0" /></div>
        : <p>統一編號：{taxId}</p>}
      {editable
        ? <div className="flex items-center gap-2"><label htmlFor="receipt-date">收據日期：</label><RocDateInput id="receipt-date" value={date} onChange={setDate} className="h-8 w-36 border-0 bg-transparent shadow-none print:p-0" /></div>
        : <p>收據日期：{date ? formatDate(date) : ""}</p>}
    </div>
    <div className="mt-2 grid grid-cols-1 items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto] print:grid-cols-[minmax(0,1fr)_auto]">
      <table className="w-full text-left">
        <thead><tr className="border-b border-border"><th className="py-1 font-medium">項目</th><th className="py-1 text-right font-medium">金額</th></tr></thead>
        <tbody>{editedRows.map((r, i) => <tr key={r.id}>
          <td className="py-1 pr-2">{editable ? <><Input aria-label={`收據項目 ${i + 1}`} value={r.label} onChange={(e) => setEditedRows((previous) => previous.map((row) => row.id === r.id ? { ...row, label: e.target.value } : row))} className="print:hidden" /><span className="hidden break-words print:block">{r.label}</span></> : r.label}</td>
          <td className="py-1 text-right font-mono">{editable ? <><div className="flex items-center justify-end gap-1 print:hidden"><Input aria-label={`收據金額 ${i + 1}`} inputMode="decimal" value={r.value} onChange={(e) => { const value = e.target.value; const amount = Number(value.replaceAll(",", "")); setEditedRows((previous) => previous.map((row) => row.id === r.id ? { ...row, value, amount: Number.isFinite(amount) ? amount : 0 } : row)); }} className="w-24 text-right" /><Button variant="ghost" size="icon" aria-label={`刪除收據項目 ${i + 1}`} title="刪除項目" onClick={() => setEditedRows((previous) => previous.filter((row) => row.id !== r.id))}><Trash2 className="size-4" /></Button></div><span className="hidden print:inline">{formatTWD(r.amount)}</span></> : formatTWD(r.amount)}</td>
        </tr>)}</tbody>
        <tfoot><tr className="border-t border-foreground text-lg font-bold"><td className="py-1">合計</td><td className="py-1 text-right font-mono">{formatTWD(total)}</td></tr></tfoot>
      </table>
      <div className="hidden flex-col items-center sm:flex print:flex"><span className="self-start text-sm">收款章：</span><div aria-hidden="true" className="mt-1 h-[3cm] w-[4.5cm]" /></div>
    </div>
    {editable && <div className="mt-2 print:hidden"><Button variant="outline" size="sm" onClick={() => { setEditedRows((previous) => [...previous, { id: nextId, label: "", amount: 0, value: "" }]); setNextId((id) => id + 1); }}><Plus className="size-4" />新增項目</Button></div>}
  </section>;
  return <article className="mx-auto max-w-[720px] bg-card text-base leading-7 shadow print:max-w-none print:shadow-none">
    {copy("第一聯　客戶收執聯", true)}
    <div className="relative border-t border-dashed border-muted-foreground"><span className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">✂ 裁切線</span></div>
    {copy("第二聯　事務所存查聯", false)}
  </article>;
}
