ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS statement_name text;
GRANT UPDATE (statement_name) ON public.profiles TO authenticated;