import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OfficeReceipt } from "@/components/ar/office-receipt";
import { officeReceiptRows } from "@/lib/factory";
import { factoryRegistrationsQuery, meQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/factory-receipt/$id")({
  head: () => ({ meta: [
    { title: "公司註銷收據 · 施慶豐事務所" },
    { name: "description", content: "公司註銷案件的事務所收據，上下聯（客戶收執聯、事務所存查聯）。" },
    { property: "og:title", content: "公司註銷收據 · 施慶豐事務所" },
    { property: "og:description", content: "事務所收據上下聯。" },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  loader: async ({ context, params }) => {
    const [rows, me] = await Promise.all([context.queryClient.ensureQueryData(factoryRegistrationsQuery), context.queryClient.ensureQueryData(meQuery)]);
    if (!me.isAdmin) throw redirect({ to: "/factory" });
    if (!rows.some((r) => r.id === params.id)) throw notFound();
  },
  component: FactoryReceipt,
});

function FactoryReceipt() {
  const { id } = Route.useParams();
  const { data: rows } = useSuspenseQuery(factoryRegistrationsQuery);
  const r = rows.find((x) => x.id === id);
  if (!r) return null;
  return <main className="min-h-screen bg-muted/40 px-4 py-6 print:bg-background print:p-0">
    <div className="mx-auto mb-4 flex max-w-[720px] flex-wrap justify-between gap-2 print:hidden">
      <Button variant="outline" onClick={() => window.history.back()}><ArrowLeft />返回</Button>
      <Button onClick={() => window.print()}><Printer />列印 / 存成 PDF</Button>
    </div>
    <OfficeReceipt customerName={r.company_name || r.factory_name} defaultTaxId={r.tax_id ?? ""} caseLabel={r.application_item ?? "公司註銷"} rows={officeReceiptRows(r)} />
  </main>;
}
