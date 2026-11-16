CREATE UNIQUE INDEX IF NOT EXISTS uq_intel_signals_msg_full ON public.intel_signals (owner_user_id, message_id, signal_type, analyzer_version);
DROP INDEX IF EXISTS public.uq_intel_signals_msg;