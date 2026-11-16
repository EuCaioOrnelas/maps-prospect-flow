-- Corrige o erro 42P10 ("there is no unique or exclusion constraint matching the ON CONFLICT specification")
-- causado pelo motor de inteligência de conversas ao gravar em public.intel_signals.
-- Seguro para rodar mais de uma vez. Não apaga dados.

-- 1) Conferência (deve retornar 0 linhas; se retornar, me envie o resultado antes de seguir):
select owner_user_id, message_id, signal_type, analyzer_version, count(*)
from public.intel_signals
where message_id is not null
group by 1,2,3,4 having count(*) > 1;

-- 2) Correção:
create unique index if not exists uq_intel_signals_msg_full
  on public.intel_signals (owner_user_id, message_id, signal_type, analyzer_version);
drop index if exists public.uq_intel_signals_msg;
