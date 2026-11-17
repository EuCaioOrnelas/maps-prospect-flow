-- Produção: opção "somente no sino" nos avisos + retirar aviso WiizePay. Seguro rodar mais de uma vez.
ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS show_popup boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.updates_list_due() RETURNS SETOF announcements LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$
SELECT a.* FROM public.announcements a LEFT JOIN public.announcement_user_state s ON s.announcement_id=a.id AND s.user_id=auth.uid()
WHERE auth.uid() IS NOT NULL AND a.show_popup AND public.update_is_available(a,auth.uid()) AND public.update_is_due(a,s,coalesce(auth.jwt()->>'session_id',auth.jwt()->>'iat',''))
ORDER BY s.last_viewed_at ASC NULLS FIRST, a.start_at DESC LIMIT 50 $f$;
UPDATE public.announcements SET status='archived', deleted_at=coalesce(deleted_at, now()) WHERE id='7c1e2a90-3b4d-4f5e-8a6b-1c2d3e4f5a60';
