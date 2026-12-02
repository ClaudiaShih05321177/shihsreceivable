import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { RocDateInput } from "@/components/ar/roc-date-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Json } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { billingStagesFor, depositDue, finalDue, readBilling, withBilling, type BillingStage } from "@/lib/factory";
import type { FactoryRegistration } from "@/lib/queries";
import { formatDate, todayISO } from "@/lib/receivables";
import { saveErrorMessage } from "@/lib/save-error";

/** 勤豐立帳：開完發票後按立帳，記下立帳日期與發票號碼。 */
export function FactoryBillingDialog({ record: r, trigger }: { record: FactoryRegistration; trigger: ReactNode }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const stages = billingStagesFor(r);
  const billed = readBilling(r.quote_terms);
  const firstOpen = () => stages.find((s) => !billed[s]) ?? stages[stages.length - 1]!;
  const [stage, setStage] = useState<BillingStage>(firstOpen);
  const [date, setDate] = useState("");
  const [no, setNo] = useState("");
  const load = (s: BillingStage) => { setStage(s); setDate(billed[s]?.date ?? todayISO()); setNo(billed[s]?.invoice_no ?? ""); };
  const amount = (s: BillingStage) => (s === "簽約金" ? depositDue(r.deposit_invoice_amount, r.invoice_type) : finalDue(r));
  const save = useMutation({
    mutationFn: async (cancel: boolean) => {
      if (!cancel && !date) throw new Error("請填立帳日期");
      const terms = withBilling(r.quote_terms, stage, cancel ? null : { date, invoice_no: no.trim() || undefined });
      const { error } = await supabase.from("factory_registrations").update({ quote_terms: terms as NonNullable<Json> }).eq("id", r.id);
      if (error) throw error;
      return cancel;
    },
    onSuccess: (cancel) => { toast.success(cancel ? "已取消立帳" : `${stage}已立帳`); qc.invalidateQueries({ queryKey: ["factory_registrations"] }); setOpen(false); },
    onError: (e) => toast.error(saveErrorMessage(e), { duration: 12000 }),
  });
  const label = (s: BillingStage) => (stages.length === 1 ? "全額" : s);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) load(firstOpen()); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>立帳 · {r.factory_name}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            {stages.map((s) => (
              <Button key={s} type="button" size="sm" variant={stage === s ? "default" : "outline"} onClick={() => load(s)}>
                {label(s)} {amount(s).toLocaleString("zh-TW")}{billed[s] ? `（已立帳 ${formatDate(billed[s]!.date)}）` : ""}
              </Button>
            ))}
          </div>
          <div className="grid gap-1"><Label>立帳日期</Label><RocDateInput value={date} onChange={setDate} /></div>
          <div className="grid gap-1"><Label htmlFor="billing-no">發票號碼</Label><Input id="billing-no" value={no} onChange={(e) => setNo(e.target.value)} placeholder="例：AB12345678（不開發票可留白）" /></div>
        </div>
        <DialogFooter className="gap-2">
          {billed[stage] && <Button variant="outline" onClick={() => { if (window.confirm(`取消${label(stage)}立帳？`)) save.mutate(true); }} disabled={save.isPending}>取消立帳</Button>}
          <Button onClick={() => save.mutate(false)} disabled={save.isPending}>{save.isPending ? "儲存中…" : "確認立帳"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
