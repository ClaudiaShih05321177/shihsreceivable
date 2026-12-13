import { Link } from "@tanstack/react-router";
import { ArrowLeft, Plus, Printer, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RocDateInput } from "@/components/ar/roc-date-input";
import { OFFICE } from "@/lib/billing";
import { filingQuoteRows, quoteAmount, quoteTotal } from "@/lib/filing-quote";
import { filingName } from "@/lib/filings";
import type { Filing } from "@/lib/queries";
import { formatTWD, todayISO } from "@/lib/receivables";

const officeSealLarge = { url: "/seals/office-seal-large.png" };
const officeSealSmall = { url: "/seals/office-seal-small-v3.png" };

/** 工商報價單／請款單：所有微調（名稱、項目、金額、備註）只留在頁面，不回寫案件或帳款。 */
export function FilingDocument({ kind, filing, serviceFee }: { kind: "quote" | "invoice"; filing: Filing; serviceFee: number }) {
  const word = kind === "quote" ? "報價" : "請款";
  const [date, setDate] = useState(() => todayISO());
  const [name, setName] = useState(() => filingName(filing));
  const [caseType, setCaseType] = useState(() => `${filing.case_type}${filing.change_detail ? `（${filing.change_detail}）` : ""}`);
  const [rows, setRows] = useState(() => filingQuoteRows({ ...filing, service_fee: serviceFee }).map((row, id) => ({ id, label: row.label, value: String(row.amount) })));
  const [nextId, setNextId] = useState(rows.length);
  const [note, setNote] = useState("");
  const amount = quoteTotal(rows);
  const seals = <div className="mt-2 flex items-end justify-center gap-2"><img src={officeSealLarge.url} alt="事務所大章" className="block min-w-0 object-contain max-w-[62%] print:max-w-none" style={{ width: "2.62cm", height: "2.62cm" }} /><img src={officeSealSmall.url} alt="事務所小章" className="block min-w-0 object-contain max-w-[32%] print:max-w-none" style={{ width: "1.35cm", height: "1.27cm" }} /></div>;
  return <main className="min-h-screen bg-muted/40 px-4 py-6 print:bg-background print:p-0">
    <div className="mx-auto mb-4 flex max-w-[720px] flex-wrap justify-between gap-2 print:hidden">
      <Button variant="outline" asChild><Link to="/filings"><ArrowLeft />返回</Link></Button>
      <Button onClick={() => window.print()}><Printer />列印 / 存成 PDF</Button>
    </div>
    <article className="mx-auto max-w-[720px] bg-card px-6 py-10 leading-7 shadow sm:px-10 print:max-w-none print:p-6 print:shadow-none">
      <header className="text-center">
        <h1 className="font-serif text-xl font-bold sm:text-2xl">{OFFICE.name}</h1>
        <p className="mt-2 text-sm">{OFFICE.address}</p><p className="text-sm">{OFFICE.phone}</p>
        <h2 className="my-6 text-2xl font-bold">{word}單</h2>
      </header>
      <div className="space-y-3 border-y border-foreground py-4">
        <div className="flex min-w-0 items-center gap-2"><span className="shrink-0">客戶名稱：</span><Input aria-label={`${word}客戶名稱`} value={name} onChange={(e) => setName(e.target.value)} className="min-w-0 print:hidden" /><span className="hidden break-words print:block">{name}</span></div>
        <div className="flex min-w-0 items-center gap-2"><span className="shrink-0">案件類型：</span><Input aria-label={`${word}案件類型`} value={caseType} onChange={(e) => setCaseType(e.target.value)} className="min-w-0 print:hidden" /><span className="hidden break-words print:block">{caseType}</span></div>
        <div className="flex flex-wrap items-center gap-2"><label htmlFor={`${kind}-date`}>{word}日期：</label><RocDateInput id={`${kind}-date`} value={date} onChange={setDate} className="w-36 border-0 bg-transparent shadow-none print:p-0" /></div>
      </div>
      <table className="mt-6 w-full table-fixed text-left">
        <thead><tr className="border-b border-border"><th className="py-2 font-medium">項目</th><th className="py-2 text-right font-medium">金額</th></tr></thead>
        <tbody>{rows.map((row, i) => <tr key={row.id}>
          <td className="py-2 pr-2"><Input aria-label={`${word}項目 ${i + 1}`} value={row.label} onChange={(e) => setRows((previous) => previous.map((r) => r.id === row.id ? { ...r, label: e.target.value } : r))} className="print:hidden" /><span className="hidden break-words print:block">{row.label}</span></td>
          <td className="py-2 text-right font-mono"><div className="flex items-center justify-end gap-1 print:hidden"><Input aria-label={`${word}金額 ${i + 1}`} inputMode="decimal" value={row.value} onChange={(e) => setRows((previous) => previous.map((r) => r.id === row.id ? { ...r, value: e.target.value } : r))} className="min-w-0 w-28 text-right" /><Button variant="ghost" size="icon" title="刪除項目" aria-label={`刪除${word}項目 ${i + 1}`} onClick={() => setRows((previous) => previous.filter((r) => r.id !== row.id))}><Trash2 className="size-4" /></Button></div><span className="hidden print:inline">{formatTWD(quoteAmount(row.value))}</span></td>
        </tr>)}</tbody>
        <tfoot><tr className="border-t border-foreground font-bold"><td className="py-3">合計</td><td className="py-3 text-right font-mono">{formatTWD(amount)}</td></tr></tfoot>
      </table>
      <div className="mt-2 print:hidden"><Button variant="outline" size="sm" onClick={() => { setRows((previous) => [...previous, { id: nextId, label: "", value: "" }]); setNextId((id) => id + 1); }}><Plus className="size-4" />新增項目</Button></div>
      <div className="mt-6 print:hidden">
        <label htmlFor={`${kind}-note`} className="text-sm font-medium">備註（有填才會印出）</label>
        <Textarea id={`${kind}-note`} value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="要給客戶看的補充說明，可留白" className="mt-1" />
      </div>
      {note.trim() ? <div className="mt-6 hidden text-sm print:flex"><span className="shrink-0">備註：</span><p className="min-w-0 whitespace-pre-wrap break-words">{note.trim()}</p></div> : null}
      {kind === "quote" ? <div className="mt-10 grid grid-cols-2 gap-6 text-sm break-inside-avoid">
        <div className="h-40 border border-foreground p-2">客戶簽章確認</div>
        <div className="flex h-40 min-w-0 flex-col border border-foreground p-2"><span>事務所簽章</span>{seals}</div>
      </div> : <div className="mt-10 flex flex-wrap items-start justify-between gap-6 text-sm break-inside-avoid">
        <div className="space-y-1"><p>匯款銀行：{OFFICE.bank}（{OFFICE.bankCode}）</p><p className="whitespace-nowrap">戶　　名：{OFFICE.accountName}</p><p>帳　　號：{OFFICE.account}</p></div>
        <div className="flex h-40 w-56 max-w-full min-w-0 flex-col border border-foreground p-2"><span>事務所簽章</span>{seals}</div>
      </div>}
    </article>
  </main>;
}
