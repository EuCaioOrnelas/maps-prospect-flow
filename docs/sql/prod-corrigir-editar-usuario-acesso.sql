-- PRODUÇÃO: corrige 'function public.user_has_real_payment(uuid) does not exist'
-- ao salvar em Admin → Usuários → Editar usuário e acesso. Seguro rodar mais de uma vez.
BEGIN;
-- Dependências do admin_manage_user_access (seguro rodar mais de uma vez)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS first_paid_at timestamptz;

CREATE OR REPLACE FUNCTION public.user_has_real_payment(_user_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $fn$
DECLARE found_payment boolean := false;
BEGIN
  IF _user_id IS NULL THEN RETURN false; END IF;
  SELECT coalesce(first_paid_at IS NOT NULL, false) INTO found_payment FROM public.profiles WHERE id = _user_id;
  IF coalesce(found_payment, false) THEN RETURN true; END IF;
  IF to_regclass('public.custom_subscription_payments') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.custom_subscription_payments WHERE user_id = $1 AND paid_at IS NOT NULL AND amount_cents > 0)'
      INTO found_payment USING _user_id;
    IF found_payment THEN RETURN true; END IF;
  END IF;
  IF to_regclass('public.pix_invoices') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.pix_invoices WHERE user_id = $1 AND status = ''paid'')'
      INTO found_payment USING _user_id;
    IF found_payment THEN RETURN true; END IF;
  END IF;
  IF to_regclass('public.partner_sales') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.partner_sales WHERE customer_user_id = $1)'
      INTO found_payment USING _user_id;
    IF found_payment THEN RETURN true; END IF;
  END IF;
  RETURN false;
END;
$fn$;
REVOKE ALL ON FUNCTION public.user_has_real_payment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_has_real_payment(uuid) TO authenticated, service_role;

COMMIT;

-- Conferência (deve retornar 1 linha):
SELECT proname FROM pg_proc WHERE proname = 'user_has_real_payment';
-- Conferência das colunas usadas pelo editor (todas devem aparecer):
SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name IN ('first_paid_at','admin_assigned_plan','is_custom_subscription','custom_subscription_id','custom_searches_limit','custom_whatsapp_numbers_limit','subscription_price_cents','requires_payment_setup','trial_will_charge_at','trial_auto_charge_cancelled','trial_auto_charge_cancelled_at');
