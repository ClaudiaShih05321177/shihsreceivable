import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OfficeReceipt } from "@/components/ar/office-receipt";
import { filingReceiptAmount } from "@/lib/filing-receipt";
import { filingName } from "@/lib/filings";
import { customersQuery, filingServiceFeesQuery, filingsQuery, meQuery } from "@/lib/queries";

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
  const filing = filings.find((f) => f.id === id);
  if (!filing) return null;
  const amount = filingReceiptAmount({ service_fee: fees[id] ?? 0 });
  return <main className="min-h-screen bg-muted/40 px-4 py-6 print:bg-background print:p-0">
    <div className="mx-auto mb-4 flex max-w-[720px] flex-wrap justify-between gap-2 print:hidden">
      <Button variant="outline" asChild><Link to="/filings"><ArrowLeft />返回</Link></Button>
      <Button onClick={() => window.print()}><Printer />列印 / 存成 PDF</Button>
    </div>
    <OfficeReceipt
      customerName={filingName(filing)}
      defaultTaxId={(filing.customer_id ? customers.find((c) => c.id === filing.customer_id)?.tax_id : null) ?? ""}
      caseLabel={`${filing.case_type}${filing.change_detail ? `（${filing.change_detail}）` : ""}`}
      rows={[{ label: "工商代辦費", amount }]}
    />
  </main>;
}
