import { useState } from "react";
import { PenLine } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { surnameWithTitle } from "@/lib/billing";

const TITLES = ["小姐", "先生", "女士"] as const;

/** 每位成員自訂單據署名：請款單 FROM 顯示這裡的內容，未設定則顯示全名。 */
export function StatementNameDialog({ userId, displayName, statementName, compact = false }: { userId: string; displayName: string; statementName?: string | null | undefined; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(statementName ?? "");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();

  async function save(next: string | null) {
    setBusy(true);
    try {
      const { error } = await supabase.from("profiles").update({ statement_name: next }).eq("id", userId);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["me"] });
      toast.success(next ? `請款單將顯示「${next}」` : "請款單將顯示全名");
      setValue(next ?? "");
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "儲存失敗");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setValue(statementName ?? ""); }}>
      <DialogTrigger asChild>
        {compact ? (
          <Button variant="ghost" size="icon" aria-label="請款單署名" className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
            <PenLine />
          </Button>
        ) : (
          <Button variant="ghost" size="sm" className="mt-3 text-xs text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-primary">
            <PenLine className="size-3.5" /> 請款單署名
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>請款單署名</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">請款單上「FROM」會顯示這裡的名稱；留空則顯示全名（{displayName}）。</p>
          <div className="space-y-1.5">
            <Label htmlFor="statement-name">署名</Label>
            <Input id="statement-name" placeholder="例如：王小姐" value={value} onChange={(e) => setValue(e.target.value)} maxLength={30} />
          </div>
          <div className="flex flex-wrap gap-2">
            {TITLES.map((t) => {
              const suggestion = surnameWithTitle(displayName, t);
              if (!suggestion) return null;
              return (
                <Button key={t} type="button" variant="outline" size="sm" onClick={() => setValue(suggestion)}>
                  {suggestion}
                </Button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" disabled={busy} onClick={() => save(value.trim() || null)}>{busy ? "儲存中…" : "儲存"}</Button>
            <Button variant="outline" disabled={busy} onClick={() => save(null)}>改用全名</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
