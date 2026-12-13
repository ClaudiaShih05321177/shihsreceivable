import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilingDocument } from "@/components/ar/filing-document";
import { filingServiceFeesQuery, filingsQuery, meQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/filing-quote/$id")({
  head: () => ({ meta: [
    { title: "工商報價單 · 應收帳款管理系統" },
    { name: "description", content: "工商案件報價單，供管理員列印及儲存PDF。" },
    { property: "og:title", content: "工商報價單 · 應收帳款管理系統" },
    { property: "og:description", content: "工商案件報價單，可微調客戶資料與費用項目，列印正式報價。" },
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
    ]);
    if (!filings.some((f) => f.id === params.id)) throw notFound();
  },
  component: QuoteAccess,
});

function QuoteAccess() {
  const { data: me } = useSuspenseQuery(meQuery);
  if (!me.isAdmin) return <div className="p-8 text-center"><p>只有管理員可以開立工商報價單。</p><Button variant="outline" asChild className="mt-4"><Link to="/filings"><ArrowLeft />返回工商進度</Link></Button></div>;
  return <FilingQuote />;
}

function FilingQuote() {
  const { id } = Route.useParams();
  const { data: filings } = useSuspenseQuery(filingsQuery);
  const { data: fees } = useSuspenseQuery(filingServiceFeesQuery);
  const filing = filings.find((f) => f.id === id);
  if (!filing) return null;
  return <FilingDocument key={id} kind="quote" filing={filing} serviceFee={fees[id] ?? 0} />;
}
