-- Safe to run on every Windows host update; preserve all existing amounts.
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS vat_refund numeric NOT NULL DEFAULT 0;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.invoices'::regclass AND conname = 'invoices_vat_refund_limit') THEN
    ALTER TABLE public.invoices ADD CONSTRAINT invoices_vat_refund_limit CHECK (vat_refund >= 0 AND vat_refund = round(vat_refund) AND vat_refund <= greatest(0, round(coalesce(vat_input, 0) + coalesce(vat_prior_credit, 0) - coalesce(vat_output, 0))));
  END IF;
END $$;