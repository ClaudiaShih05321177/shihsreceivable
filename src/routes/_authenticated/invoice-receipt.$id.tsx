import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OfficeReceipt } from "@/components/ar/office-receipt";
import { feeLabel } from "@/lib/fee-labels";
import { customersQuery, invoiceQuery, meQuery } from "@/lib/queries";
import { statementItemPrefix, type FeeItems } from "@/lib/receivables";
import { officeReceiptItems } from "@/lib/office-receipt";

export const Route = createFileRoute("/_authenticated/invoice-receipt/$id")({
  head: () => ({ meta: [
    { title: "帳款收據 · 應收帳款管理系統" },
    { name: "description", content: "事務所應收帳款收據上下聯（客戶收執聯、事務所存查聯）。" },
    { property: "og:title", content: "帳款收據 · 應收帳款管理系統" },
    { property: "og:description", content: "事務所收據上下聯。" },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  loader: async ({ context, params }) => {
    const [inv] = await Promise.all([
      context.queryClient.ensureQueryData(invoiceQuery(params.id)),
      context.queryClient.ensureQueryData(customersQuery),
      context.queryClient.ensureQueryData(meQuery),
    ]);
    if (!inv) throw notFound();
  },
  component: InvoiceReceipt,
});

function InvoiceReceipt() {
  const { id } = Route.useParams();
  const { data: inv } = useSuspenseQuery(invoiceQuery(id));
  const { data: customers } = useSuspenseQuery(customersQuery);
  const { data: me } = useSuspenseQuery(meQuery);
  if (!me.isAdmin) return <div className="p-8 text-center"><p>只有管理員可以開立收據。</p><Button variant="outline" asChild className="mt-4"><Link to="/invoices"><ArrowLeft />返回應收帳款</Link></Button></div>;
  if (!inv) return null;
  const customer = customers.find((c) => c.id === inv.customer_id);
  const rows = officeReceiptItems(inv.items as FeeItems).map((i) => ({ label: `${statementItemPrefix(inv, i.name)}${feeLabel(i.name, inv.item_years)}`, amount: i.amount }));
  return <main className="min-h-screen bg-muted/40 px-4 py-6 print:bg-background print:p-0">
    <div className="mx-auto mb-4 flex max-w-[720px] flex-wrap justify-between gap-2 print:hidden">
      <Button variant="outline" asChild><Link to="/invoices/$id" params={{ id: inv.id }}><ArrowLeft />返回</Link></Button>
      <Button onClick={() => window.print()}><Printer />列印 / 存成 PDF</Button>
    </div>
    <OfficeReceipt
      customerName={customer?.name ?? inv.customer?.name ?? "—"}
      defaultTaxId={customer?.tax_id ?? ""}
      rows={rows}
    />
  </main>;
}
