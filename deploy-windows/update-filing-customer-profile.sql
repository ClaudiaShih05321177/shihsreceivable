-- Filing closers (admin, CA, MN, CL) may read and update a linked customer's
-- name, responsible person and address for company changes. ASCII only.
CREATE OR REPLACE FUNCTION public.filing_customer_profile(_customer_id uuid)
RETURNS TABLE(name text, contact_person text, address text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_filing_closer(auth.uid()) THEN
    RAISE EXCEPTION '%', U&'\6C92\6709\6B0A\9650';
  END IF;
  RETURN QUERY SELECT c.name, c.contact_person, c.address FROM public.customers c WHERE c.id = _customer_id;
END $$;
REVOKE ALL ON FUNCTION public.filing_customer_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.filing_customer_profile(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_filing_customer_profile(_customer_id uuid, _name text, _contact text, _address text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text := nullif(btrim(coalesce(_name, '')), '');
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_filing_closer(auth.uid()) THEN
    RAISE EXCEPTION '%', U&'\6C92\6709\6B0A\9650\4FEE\6539\5BA2\6236\8CC7\6599';
  END IF;
  IF n IS NULL THEN RAISE EXCEPTION '%', U&'\8ACB\8F38\5165\516C\53F8\540D\7A31'; END IF;
  UPDATE public.customers SET name = n,
    contact_person = nullif(btrim(coalesce(_contact, '')), ''),
    address = nullif(btrim(coalesce(_address, '')), '')
  WHERE id = _customer_id;
  IF NOT FOUND THEN RAISE EXCEPTION '%', U&'\627E\4E0D\5230\5BA2\6236'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_filing_customer_profile(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_filing_customer_profile(uuid, text, text, text) TO authenticated, service_role;
