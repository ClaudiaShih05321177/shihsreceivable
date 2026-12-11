UPDATE public.customers SET staff_code = upper(left(customer_code, 2))
WHERE coalesce(staff_code, '') = '' AND customer_code ~* '^[A-Z]{2}' AND upper(left(customer_code, 2)) <> 'CF';

CREATE OR REPLACE FUNCTION public.keep_customer_staff_code()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF coalesce(NEW.staff_code, '') = '' THEN
    IF TG_OP = 'UPDATE' AND coalesce(OLD.staff_code, '') <> '' THEN
      NEW.staff_code := OLD.staff_code;
    ELSIF TG_OP = 'UPDATE' AND OLD.customer_code ~* '^[A-Z]{2}' AND upper(left(OLD.customer_code, 2)) <> 'CF' THEN
      NEW.staff_code := upper(left(OLD.customer_code, 2));
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS customers_keep_staff_code ON public.customers;
CREATE TRIGGER customers_keep_staff_code BEFORE UPDATE ON public.customers
FOR EACH ROW EXECUTE FUNCTION public.keep_customer_staff_code();