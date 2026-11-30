const receiptSeal = { url: "/seals/receipt-seal-transparent.png" };
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RocDateInput } from "@/components/ar/roc-date-input";
import { OFFICE } from "@/lib/billing";
import { filingReceiptAmount } from "@/lib/filing-receipt";
import { filingName } from "@/lib/filings";
import { customersQuery, filingServiceFeesQuery, filingsQuery, meQuery } from "@/lib/queries";
import { formatDate, formatTWD } from "@/lib/receivables";

export const Route = createFileRoute("/_authenticated/filing-receipt/$id")({
  head: () => ({ meta: [
    { title: "工商代辦費收據 · 應收帳款管理系統" },
    { name: "description", content: "工商案件代辦費收據上下聯（客戶收執聯、事務所存查聯），供管理員列印及儲存PDF。" },
    { property: "og:title", content: "工商代辦費收據 · 應收帳款管理系統" },
    { property: "og:description", content: "工商案件代辦費收據，僅列工商代辦費。" },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  loader: async ({ context, params }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me.isAdmin) return;
    const [filings] = await Promise.all([
      context.queryClient.ensureQueryData(filingsQuery),
      context.queryClient.ensureQueryData(filingServiceFeesQuery),
      context.queryClient.ensureQueryData(customersQuery),
    ]);
    if (!filings.some((f) => f.id === params.id)) throw notFound();
  },
  component: ReceiptAccess,
});

function ReceiptAccess() {
  const { data: me } = useSuspenseQuery(meQuery);
  if (!me.isAdmin) return <div className="p-8 text-center"><p>只有管理員可以開立工商代辦費收據。</p><Button variant="outline" asChild className="mt-4"><Link to="/filings"><ArrowLeft />返回工商進度</Link></Button></div>;
  return <FilingReceipt />;
}

function FilingReceipt() {
  const { id } = Route.useParams();
  const { data: filings } = useSuspenseQuery(filingsQuery);
  const { data: fees } = useSuspenseQuery(filingServiceFeesQuery);
  const { data: customers } = useSuspenseQuery(customersQuery);
  const [date, setDate] = useState("");
  const [tax, setTax] = useState<string | null>(null);
  const filing = filings.find((f) => f.id === id);
  if (!filing) return null;
  const amount = filingReceiptAmount({ service_fee: fees[id] ?? 0 });
  const taxDefault = (filing.customer_id ? customers.find((c) => c.id === filing.customer_id)?.tax_id : null) ?? "";
  const [taxId, setTaxId] = [tax ?? taxDefault, setTax];
  const copy = (label: string, editable: boolean) => <section aria-label={label} className="flex flex-col px-6 py-5 sm:px-10 print:h-[138mm] print:px-8 print:py-4">
    <header className="relative text-center">
      <span className="absolute right-0 top-0 rounded border border-foreground px-2 text-sm">{label}</span>
      <h1 className="font-serif text-xl font-bold">{OFFICE.name}</h1>
      <p className="mt-1 text-sm">統一編號：{OFFICE.taxId}　地址：{OFFICE.address}　{OFFICE.phone}</p>
      <h2 className="my-3 text-2xl font-bold tracking-[0.5em]">收據</h2>
    </header>
    <div className="grid gap-1 border-y border-foreground py-2 sm:grid-cols-2">
      <p className="break-words sm:col-span-2">客戶名稱：{filingName(filing)}</p>
      {editable
        ? <div className="flex items-center gap-2"><label htmlFor="receipt-tax">統一編號：</label><input id="receipt-tax" value={taxId} onChange={(e) => setTaxId(e.target.value)} className="w-40 rounded bg-transparent px-1 outline-hidden hover:bg-muted focus:ring-1 focus:ring-ring print:hover:bg-transparent print:ring-0" /></div>
        : <p>統一編號：{taxId}</p>}
      {editable
        ? <div className="flex items-center gap-2"><label htmlFor="receipt-date">收據日期：</label><RocDateInput id="receipt-date" value={date} onChange={setDate} className="h-8 w-36 border-0 bg-transparent shadow-none print:p-0" /></div>
        : <p>收據日期：{date ? formatDate(date) : ""}</p>}
      <p className="sm:col-span-2">案件類型：{filing.case_type}{filing.change_detail ? `（${filing.change_detail}）` : ""}</p>
    </div>
    <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
      <table className="w-full text-left">
        <thead><tr className="border-b border-border"><th className="py-1 font-medium">項目</th><th className="py-1 text-right font-medium">金額</th></tr></thead>
        <tbody><tr><td className="py-2">工商代辦費</td><td className="py-2 text-right font-mono">{formatTWD(amount)}</td></tr></tbody>
        <tfoot><tr className="border-t border-foreground text-lg font-bold"><td className="py-1">合計</td><td className="py-1 text-right font-mono">{formatTWD(amount)}</td></tr></tfoot>
      </table>
      <div className="flex flex-col items-center"><span className="self-start text-sm">收款章：</span><img src={receiptSeal.url} alt="事務所收據章" style={{ width: "4.43cm", height: "auto", maxWidth: "none", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }} className="mt-1 object-contain" /></div>
    </div>
  </section>;
  return <main className="min-h-screen bg-muted/40 px-4 py-6 print:bg-background print:p-0">
    <div className="mx-auto mb-4 flex max-w-[720px] flex-wrap justify-between gap-2 print:hidden">
      <Button variant="outline" asChild><Link to="/filings"><ArrowLeft />返回</Link></Button>
      <Button onClick={() => window.print()}><Printer />列印 / 存成 PDF</Button>
    </div>
    <article className="mx-auto max-w-[720px] bg-card text-base leading-7 shadow print:max-w-none print:shadow-none">
      {copy("第一聯　客戶收執聯", true)}
      <div className="relative border-t border-dashed border-muted-foreground text-center"><span className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">✂ 裁切線</span></div>
      {copy("第二聯　事務所存查聯", false)}
    </article>
  </main>;
}
