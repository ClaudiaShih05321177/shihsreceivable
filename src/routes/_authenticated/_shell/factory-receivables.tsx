import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Printer, ExternalLink, FileText, HandCoins, ClipboardCheck, Receipt, Search } from "lucide-react";
import { useState } from "react";

import { FactoryBillingDialog } from "@/components/ar/factory-billing-dialog";
import { FactoryPaymentDialog } from "@/components/ar/factory-payment-dialog";
import { FactoryFormDialog } from "@/components/ar/factory-form-dialog";
import { Money, PageHeader } from "@/components/ar/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { billingStatus, readBilling, usesOfficeDocs, factoryYearStats, isFactoryClosed, depositDue, finalDue, issuesInvoice, projectArStatus, projectOutstanding } from "@/lib/factory";
import { factoryRegistrationsQuery, meQuery } from "@/lib/queries";
import { formatDate } from "@/lib/receivables";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_shell/factory-receivables")({
  head: () => ({
    meta: [
      { title: "勤豐應收帳款 · 勤豐工商顧問" },
      { name: "description", content: "勤豐工商顧問專案應收帳款：報價、簽約金、尾款、規費與其他費用的請款與收款。" },
      { property: "og:title", content: "勤豐應收帳款 · 勤豐工商顧問" },
      { property: "og:description", content: "專案簽約金與尾款收款追蹤。" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(factoryRegistrationsQuery),
  component: FactoryReceivablesPage,
});

const FACTORY_LOST = "未成交結案";
const EINVOICE_URL = "https://www.einvoice.nat.gov.tw/";

function FactoryReceivablesPage() {
  const { data: rows } = useSuspenseQuery(factoryRegistrationsQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"unbilled" | "closed" | "open" | "paid">("closed");
  const [statYear, setStatYear] = useState(new Date().getFullYear());
  const stats = factoryYearStats(rows, statYear);
  const inTab = (r: (typeof rows)[number], t: typeof tab) =>
    t === "unbilled" ? r.stage !== FACTORY_LOST && billingStatus(r) !== "已請款" && projectOutstanding(r) > 0 :
    t === "open" ? !isFactoryClosed(r.stage) : r.stage === "核准結案" && (t === "paid" ? projectOutstanding(r) <= 0 : projectOutstanding(r) > 0);
  const countOf = (t: typeof tab) => rows.filter((r) => inTab(r, t)).length;
  const showOpen = tab === "open";
  const base = rows.filter((r) => inTab(r, tab));
  const kw = q.trim().toLowerCase();
  const filtered = kw
    ? base.filter((r) =>
        [r.factory_name, r.company_name, r.tax_id, r.application_item, r.po_number, r.ar_notes]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(kw)),
      )
    : base;
  const total = filtered.reduce((s, r) => s + projectOutstanding(r), 0);
  return (
    <>
      <PageHeader
        eyebrow="勤豐工商顧問有限公司"
        title="應收帳款"
        description={`未收餘額合計 ${total.toLocaleString("zh-TW")} 元`}
        actions={<Button variant="outline" asChild><a href={EINVOICE_URL} target="_blank" rel="noopener noreferrer"><ExternalLink /> 財政部電子發票平台</a></Button>}
      />
      <section aria-label="年度顧問費統計" className="mb-4 rounded-lg border bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">年度顧問費統計</h2>
          <select aria-label="統計年度" value={statYear} onChange={(e) => setStatYear(Number(e.target.value))} className="rounded-md border bg-background px-2 py-1 text-sm">
            {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i).map((y) => <option key={y} value={y}>{y - 1911} 年度</option>)}
          </select>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><dt className="text-muted-foreground">結案件數</dt><dd className="text-xl font-semibold">{stats.count}</dd></div>
          <div><dt className="text-muted-foreground">顧問費（未稅）</dt><dd className="text-xl font-semibold"><Money value={stats.fee} /></dd></div>
          <div><dt className="text-muted-foreground">已收款</dt><dd className="text-xl font-semibold"><Money value={stats.received} /></dd></div>
          <div><dt className="text-muted-foreground">未收餘額</dt><dd className="text-xl font-semibold"><Money value={stats.outstanding} /></dd></div>
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">以核准結案日期所在的年度認列；已收款含簽約金與尾款。</p>
      </section>
      <div className="sticky-bar">
<div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="搜尋廠名、公司名稱、統編、申辦項目、PO…" value={q} onChange={(e) => setQ(e.target.value)} className="bg-card pl-9" />
      </div>
      <div className="mb-4 flex gap-2">
        <Button size="sm" variant={tab === "unbilled" ? "default" : "outline"} onClick={() => setTab("unbilled")}>待請款 {countOf("unbilled")}</Button>
        <Button size="sm" variant={tab === "closed" ? "default" : "outline"} onClick={() => setTab("closed")}>已結案待收 {countOf("closed")}</Button>
        <Button size="sm" variant={tab === "open" ? "default" : "outline"} onClick={() => setTab("open")}>進行中 {countOf("open")}</Button>
        <Button size="sm" variant={tab === "paid" ? "default" : "outline"} onClick={() => setTab("paid")}>已收清 {countOf("paid")}</Button>
      </div>
      </div>
      <div className="grid gap-3">
        {base.length === 0 && <div className="ledger-card py-10 text-center text-sm text-muted-foreground">{showOpen ? "沒有進行中的案件" : tab === "paid" ? "尚無已收清的案件" : tab === "unbilled" ? "沒有待請款的案件" : "沒有待收款的結案案件"}</div>}
        {false && <div className="ledger-card py-10 text-center text-sm text-muted-foreground">尚無案件，請先到工廠登記進度新增</div>}
        {base.length > 0 && filtered.length === 0 && <div className="ledger-card py-10 text-center text-sm text-muted-foreground">找不到符合「{q}」的案件</div>}
        {filtered.map((r) => {
          const status = projectArStatus(r);
          const left = projectOutstanding(r);
          const bill = billingStatus(r);
          const name = <span className="font-medium">{r.factory_name}</span>;
          return (
            <div key={r.id} className="ledger-card grid gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {me.isAdmin ? (
                    <FactoryFormDialog record={r} focus="ar" trigger={<button type="button" className="text-left text-primary underline-offset-4 hover:underline" aria-label={`修改 ${r.factory_name} 帳款`}>{name}</button>} />
                  ) : name}
                  <div className="text-xs text-muted-foreground">{[r.application_item, r.invoice_type].filter(Boolean).join(" · ")}</div>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs">
                    <span className={cn("rounded-full px-2 py-0.5 font-medium", bill === "已請款" ? "bg-primary/10 text-primary" : bill === "未請款" ? "bg-destructive/10 text-destructive" : "bg-warning/15 text-warning")}>{bill}</span>
                    {Object.entries(readBilling(r.quote_terms)).map(([s, e]) => <span key={s} className="text-muted-foreground">{s}立帳 {formatDate(e.date)}{e.invoice_no ? ` · ${e.invoice_no}` : ""}</span>)}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", left <= 0 ? "bg-primary/10 text-primary" : "bg-warning/15 text-warning")}>{status}</span>
                  <div className="mt-1 text-xs text-muted-foreground">未收</div>
                  <div className="text-lg font-semibold"><Money value={left} /></div>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                <dt className="text-muted-foreground">簽約金應收</dt><dd className="text-right"><Money value={depositDue(r.deposit_invoice_amount, r.invoice_type)} /></dd>
                <dt className="text-muted-foreground">簽約金已收</dt><dd className="text-right"><Money value={Number(r.deposit_received_amount)} />{r.deposit_received_date && <span className="block text-xs text-muted-foreground">{formatDate(r.deposit_received_date)}</span>}</dd>
                <dt className="text-muted-foreground">尾款應收</dt><dd className="text-right"><Money value={finalDue(r)} /></dd>
                <dt className="text-muted-foreground">尾款已收</dt><dd className="text-right"><Money value={Number(r.final_received_amount)} />{r.final_received_date && <span className="block text-xs text-muted-foreground">{formatDate(r.final_received_date)}</span>}</dd>
              </dl>
              {r.ar_notes && <p className="text-sm text-muted-foreground">{r.ar_notes}</p>}
              {me.isAdmin && (
                <div className="flex flex-wrap gap-1 border-t pt-2">
                  <FactoryBillingDialog record={r} trigger={<Button size="sm" variant={bill === "已請款" ? "ghost" : "default"}><ClipboardCheck className="size-3.5" /> 立帳</Button>} />
                  {left > 0 ? <FactoryPaymentDialog record={r} trigger={<Button size="sm" variant="outline"><HandCoins className="size-3.5" /> 登帳</Button>} /> : <span className="self-center px-2 text-xs text-muted-foreground">已收訖</span>}
                  <Button asChild variant="ghost" size="sm"><Link to="/factory-doc/$id" params={{ id: r.id }} search={{ type: "quote", stage: "尾款" }}><FileText className="size-3.5" /> 報價單</Link></Button>
                  <Button asChild variant="ghost" size="sm"><Link to="/factory-doc/$id" params={{ id: r.id }} search={{ type: "invoice", stage: status === "簽約金待收" ? "訂金" : "尾款" }}><Receipt className="size-3.5" /> 請款單</Link></Button>
                  {usesOfficeDocs(r.application_item) && <Button asChild variant="ghost" size="sm"><Link to="/factory-receipt/$id" params={{ id: r.id }}><Printer className="size-3.5" /> 收據</Link></Button>}
                  {issuesInvoice(r.invoice_type) && <Button asChild variant="ghost" size="sm"><a href={EINVOICE_URL} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-3.5" /> 開發票</a></Button>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
