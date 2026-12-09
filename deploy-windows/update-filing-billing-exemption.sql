ALTER TABLE public.filings ADD COLUMN IF NOT EXISTS billing_exempt boolean NOT NULL DEFAULT false;
GRANT SELECT (billing_exempt) ON public.filings TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_filing_billing_exemption()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.billing_exempt) OR
     (TG_OP = 'UPDATE' AND NEW.billing_exempt IS DISTINCT FROM OLD.billing_exempt) THEN
    IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
      RAISE EXCEPTION '%', U&'\53EA\6709\7BA1\7406\54E1\53EF\4EE5\8A2D\5B9A\514D\7ACB\5E33';
    END IF;
    IF NEW.billing_exempt AND (NEW.stage <> U&'\7D50\6848' OR NEW.invoice_id IS NOT NULL) THEN
      RAISE EXCEPTION '%', U&'\53EA\6709\5DF2\7D50\6848\4E14\5C1A\672A\7ACB\5E33\7684\6848\4EF6\53EF\4EE5\514D\7ACB\5E33';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'guard_filing_billing_exemption' AND tgrelid = 'public.filings'::regclass) THEN
    CREATE TRIGGER guard_filing_billing_exemption BEFORE INSERT OR UPDATE ON public.filings
      FOR EACH ROW EXECUTE FUNCTION public.guard_filing_billing_exemption();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_filing_billing_exempt(_filing_id uuid, _exempt boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f public.filings%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION '%', U&'\53EA\6709\7BA1\7406\54E1\53EF\4EE5\8A2D\5B9A\514D\7ACB\5E33';
  END IF;
  SELECT * INTO f FROM public.filings WHERE id = _filing_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '%', U&'\627E\4E0D\5230\6848\4EF6'; END IF;
  IF f.stage <> U&'\7D50\6848' OR f.invoice_id IS NOT NULL THEN
    RAISE EXCEPTION '%', U&'\53EA\6709\5DF2\7D50\6848\4E14\5C1A\672A\7ACB\5E33\7684\6848\4EF6\53EF\4EE5\8A2D\5B9A\514D\7ACB\5E33';
  END IF;
  UPDATE public.filings SET billing_exempt = _exempt WHERE id = _filing_id;
END $$;
REVOKE ALL ON FUNCTION public.set_filing_billing_exempt(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_filing_billing_exempt(uuid, boolean) TO authenticated, service_role;