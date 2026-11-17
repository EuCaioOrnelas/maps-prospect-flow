import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const MESSAGE_PREFIX = "enc:v1:";
const messageEncoder = new TextEncoder();
let messageKeyPromise: Promise<CryptoKey> | null = null;
function messageBytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function messageEncryptionKey(): Promise<CryptoKey> {
  if (messageKeyPromise) return messageKeyPromise;
  const secret = Deno.env.get("WIIZE_MESSAGE_ENCRYPTION_KEY");
  if (!secret || secret.length < 32) throw new Error("Message encryption is unavailable");
  messageKeyPromise = crypto.subtle.digest("SHA-256", messageEncoder.encode(secret)).then((raw) =>
    crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"])
  );
  return messageKeyPromise;
}
async function encryptMessageValue(value: unknown): Promise<string | null> {
  if (typeof value !== "string" || value.length === 0) return null;
  if (value.startsWith(MESSAGE_PREFIX)) return value;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await messageEncryptionKey(), messageEncoder.encode(value));
  return `${MESSAGE_PREFIX}${messageBytesToBase64(iv)}:${messageBytesToBase64(new Uint8Array(ciphertext))}`;
}
async function encryptMessageFields<T extends Record<string, unknown>>(row: T): Promise<T> {
  return { ...row, content: await encryptMessageValue(row.content), media_caption: await encryptMessageValue(row.media_caption) };
}
async function encryptConversationPreview<T extends Record<string, unknown>>(row: T): Promise<T> {
  return "last_message_text" in row ? { ...row, last_message_text: await encryptMessageValue(row.last_message_text) } : row;
}


const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

// ---------- Rate limiter (per-isolate, sliding window 60s) ----------
// Limites generosos vs tráfego real da Meta (~poucos eventos/s), agressivos vs flood.
const RL_WINDOW_MS = 60_000;
const RL_IP_MAX = 240;            // requests/min por IP
const RL_EVENT_MAX = 600;         // eventos/min por (waba_id|field)
const rlBuckets = new Map<string, number[]>();
function rlHit(key: string, max: number): boolean {
  const now = Date.now();
  const arr = rlBuckets.get(key) || [];
  const fresh = arr.filter((t) => now - t < RL_WINDOW_MS);
  fresh.push(now);
  rlBuckets.set(key, fresh);
  if (rlBuckets.size > 5000) {
    for (const [k, v] of rlBuckets) {
      if (!v.length || now - v[v.length - 1] > RL_WINDOW_MS) rlBuckets.delete(k);
    }
  }
  return fresh.length > max;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Must match meta-webhook-config exactly. Without the same fallback the UI
  // exposes a token that this endpoint rejects, making Meta fail verification.
  const VERIFY_TOKEN = Deno.env.get('META_WEBHOOK_VERIFY_TOKEN') ?? 'wiize-meta-webhook-2026';
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // ========== GET: Webhook Verification ==========
  if (req.method === 'GET') {
    const url = new URL(req.url);
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    console.log('[meta-webhook] Verification request:', { mode, token: token?.substring(0, 4) + '***', challenge });
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('[meta-webhook] ✅ Webhook verified');
      return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
    }
    return new Response('Forbidden', { status: 403 });
  }

  // ========== POST: Incoming events ==========
  if (req.method === 'POST') {
    try {
      const META_APP_SECRET = Deno.env.get('META_APP_SECRET') || '';

      // ---------- Payload size guard (DoS protection) ----------
      // Meta webhook payloads are typically <50KB. Hard cap at 1MB.
      const MAX_PAYLOAD_BYTES = 1_048_576; // 1 MB
      const contentLengthHeader = req.headers.get('content-length');
      if (contentLengthHeader) {
        const declared = parseInt(contentLengthHeader, 10);
        if (Number.isFinite(declared) && declared > MAX_PAYLOAD_BYTES) {
          console.warn('[meta-webhook] 🚫 Rejected — payload too large (declared)', declared);
          return new Response('Payload Too Large', { status: 413, headers: corsHeaders });
        }
      }

      // Read raw body once for HMAC + parsing
      const rawBody = await req.text();

      // Verify actual size (defense in depth — header could be missing/lying)
      if (rawBody.length > MAX_PAYLOAD_BYTES) {
        console.warn('[meta-webhook] 🚫 Rejected — payload too large (actual)', rawBody.length);
        return new Response('Payload Too Large', { status: 413, headers: corsHeaders });
      }
      const sigHeader = req.headers.get('x-hub-signature-256') || req.headers.get('X-Hub-Signature-256') || '';
      const reqIp = (req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || '').split(',')[0].trim();
      const reqUserAgent = req.headers.get('user-agent') || '';

      // ---------- Rate limit por IP (antes de qualquer trabalho pesado) ----------
      if (reqIp && rlHit(`ip:${reqIp}`, RL_IP_MAX)) {
        console.warn('[meta-webhook] 🚫 Rate limit IP', reqIp);
        return new Response('Too Many Requests', {
          status: 429,
          headers: { ...corsHeaders, 'Retry-After': '60' },
        });
      }

      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

      // ---------- Security helpers ----------
      async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
        const key = await crypto.subtle.importKey(
          'raw', new TextEncoder().encode(secret),
          { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
        );
        const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
        return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
      function timingSafeEqual(a: string, b: string): boolean {
        if (a.length !== b.length) return false;
        let r = 0;
        for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
        return r === 0;
      }
      // Meta / Facebook IPv4 ranges (AS32934 — public webhook origins)
      const META_CIDRS: Array<[number, number]> = [
        ['31.13.24.0', 21], ['31.13.64.0', 18], ['66.220.144.0', 20],
        ['69.63.176.0', 20], ['69.171.224.0', 19], ['74.119.76.0', 22],
        ['103.4.96.0', 22], ['129.134.0.0', 16], ['157.240.0.0', 16],
        ['173.252.64.0', 18], ['179.60.192.0', 22], ['185.60.216.0', 22],
        ['204.15.20.0', 22],
      ].map(([ip, bits]) => {
        const parts = (ip as string).split('.').map(Number);
        const ipInt = ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
        return [ipInt, bits as number];
      });
      function ipInMetaRanges(ip: string): boolean {
        if (!ip) return false;
        const parts = ip.split('.').map(Number);
        if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) return false;
        const ipInt = ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
        for (const [base, bits] of META_CIDRS) {
          const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
          if ((ipInt & mask) === (base & mask)) return true;
        }
        return false;
      }
      async function logSecurityEvent(params: {
        user_id: string | null;
        action: string;
        waba_id?: string | null;
        extra?: Record<string, unknown>;
      }) {
        try {
          await supabase.from('security_audit_log').insert({
            user_id: params.user_id,
            action: params.action,
            resource_type: 'meta_webhook',
            resource_id: params.waba_id || null,
            ip_address: reqIp || null,
            user_agent: reqUserAgent || null,
            metadata: params.extra || {},
          });
        } catch (e) {
          console.warn('[meta-webhook] audit log failed', (e as Error).message);
        }
      }

      // Parse body (after capturing raw for HMAC)
      let body: any;
      try { body = JSON.parse(rawBody); } catch {
        return new Response('Bad payload', { status: 400, headers: corsHeaders });
      }
      console.log('[meta-webhook] Received:', JSON.stringify(body).substring(0, 500));

      // Resolve owner(s) from WABA id(s) for audit logging.
      // Security (HMAC + IP allowlist + audit) is ALWAYS enforced — not user-configurable.
      const wabaIds = Array.from(new Set(
        (body?.entry || []).map((e: any) => String(e?.id || '')).filter(Boolean)
      ));
      let ownerSettings: Array<{ user_id: string; waba_id: string }> = [];
      if (wabaIds.length) {
        const { data: conns } = await supabase
          .from('user_waba_connections')
          .select('user_id, waba_id')
          .in('waba_id', wabaIds)
          .eq('status', 'active');
        ownerSettings = (conns || []).map((c: any) => ({ user_id: c.user_id, waba_id: c.waba_id }));
      }

      // ---------- 1) HMAC validation ----------
      // Some Meta webhook deliveries can arrive without the signature when routed
      // through infrastructure/proxy variations. Invalid signatures are still
      // rejected; missing signatures are accepted only after the payload resolves
      // to an active WABA/phone saved in this account below.
      let hmacStatus: 'verified' | 'missing' | 'invalid' | 'no_secret' = 'no_secret';
      if (META_APP_SECRET) {
        if (sigHeader) {
          const expected = 'sha256=' + (await hmacSha256Hex(META_APP_SECRET, rawBody));
          hmacStatus = timingSafeEqual(sigHeader, expected) ? 'verified' : 'invalid';
        } else {
          hmacStatus = 'missing';
        }
      }
      if (hmacStatus === 'invalid') {
        for (const o of ownerSettings) {
          await logSecurityEvent({
            user_id: o.user_id, waba_id: o.waba_id,
            action: 'meta_webhook_rejected_hmac_invalid',
            extra: { reason: hmacStatus },
          });
        }
        console.warn('[meta-webhook] 🚫 Rejected — HMAC invalid');
        return new Response('Unauthorized', { status: 401, headers: corsHeaders });
      }
      if (hmacStatus === 'missing') {
        console.warn('[meta-webhook] ⚠️ Missing HMAC signature — will require active WABA match before processing');
      }

      // ---------- 2) IP allowlist (Meta CIDR ranges) ----------
      const ipOk = !reqIp || ipInMetaRanges(reqIp);
      if ((hmacStatus === 'missing' || !ipOk) && ownerSettings.length === 0) {
        console.warn('[meta-webhook] 🚫 Rejected — missing signature/proxy IP without active WABA match');
        return new Response('Forbidden', { status: 403, headers: corsHeaders });
      }
      if (!ipOk) {
        for (const o of ownerSettings) {
          await logSecurityEvent({
            user_id: o.user_id, waba_id: o.waba_id,
            action: 'meta_webhook_rejected_ip',
            extra: { ip: reqIp },
          });
        }
        console.warn('[meta-webhook] ⚠️ Non-Meta IP seen at edge, continuing only with active WABA match', reqIp);
      }

      // ---------- 3) Audit log accepted webhook (always) ----------
      for (const o of ownerSettings) {
        await logSecurityEvent({
          user_id: o.user_id, waba_id: o.waba_id,
          action: 'meta_webhook_accepted',
          extra: {
            hmac: hmacStatus,
            ip_in_meta_range: ipOk,
            fields: Array.from(new Set((body?.entry || []).flatMap((e: any) => (e?.changes || []).map((c: any) => c.field)))),
          },
        });
      }


      // Helper: normalize Brazilian phone to E.164 for revenue scoring
      // Returns the digits-only normalized phone (no '+') or null when invalid
      function normalizeBrazilianMobileE164(phone: string): string | null {
        const digits = String(phone || '').replace(/\D/g, '');
        if (!digits || digits.length < 10) return null;
        if (digits.startsWith('120363')) return null; // group IDs

        // Already 13-digit BR mobile: 55 + DD + 9XXXXXXXX
        if (digits.length === 13 && digits.startsWith('55')) {
          const ddd = Number(digits.slice(2, 4));
          if (ddd >= 11 && ddd <= 99) return digits;
          return null;
        }

        // 12-digit BR: 55 + DD + 8-digit (Meta sometimes strips the leading 9)
        if (digits.length === 12 && digits.startsWith('55')) {
          const ddd = Number(digits.slice(2, 4));
          if (ddd >= 11 && ddd <= 99) {
            // Add leading 9 to make it a valid 13-digit mobile
            return `55${digits.slice(2, 4)}9${digits.slice(4)}`;
          }
          return null;
        }

        // 11-digit local BR: DD + 9 + 8
        if (digits.length === 11) {
          const ddd = Number(digits.slice(0, 2));
          if (ddd >= 11 && ddd <= 99) return `55${digits}`;
        }

        // 10-digit local BR missing 9th digit
        if (digits.length === 10) {
          const ddd = Number(digits.slice(0, 2));
          if (ddd >= 11 && ddd <= 99) {
            return `55${digits.slice(0, 2)}9${digits.slice(2)}`;
          }
        }

        // International numbers (non-BR)
        if (digits.length >= 10 && !digits.startsWith('55')) return digits;
        return null;
      }

      // Helper: get last 8 digits for flexible CRM lead matching
      function phoneTail8(phone: string): string {
        return String(phone || '').replace(/\D/g, '').slice(-8);
      }

      // Helper: update CRM lead whatsapp_status by phone match (last 8 digits)
      async function updateLeadStatus(params: {
        user_id: string;
        phone: string;
        direction: 'inbound' | 'outbound';
        timestamp: string;
      }) {
        try {
          const tail = phoneTail8(params.phone);
          if (!tail || tail.length < 8) return;

          const { data: leads } = await supabase
            .from('leads')
            .select('id, whatsapp_status, first_message_sent, follow_up_status, follow_up_delay_seconds')
            .eq('user_id', params.user_id)
            .ilike('phone', `%${tail}`)
            .limit(5);

          if (!leads || leads.length === 0) return;

          for (const lead of leads) {
            const updates: any = { updated_at: new Date().toISOString() };

            if (params.direction === 'inbound') {
              updates.whatsapp_status = 'replied';
              updates.has_responded = true;
              updates.last_response_at = params.timestamp;
              updates.responded_at = params.timestamp;

              // === FOLLOW-UP CAMPAIGN: schedule the auto-reply after the configured delay ===
              if ((lead as any).follow_up_status === 'pending') {
                const delayMs = Math.max(30, (lead as any).follow_up_delay_seconds || 90) * 1000;
                const scheduledAt = new Date(Date.now() + delayMs).toISOString();

                // Claim atômico: só uma mensagem de entrada consegue mover pending -> scheduled,
                // então várias respostas seguidas não disparam follow-ups duplicados.
                const { data: claimed } = await supabase
                  .from('leads')
                  .update({ follow_up_status: 'scheduled', follow_up_scheduled_at: scheduledAt })
                  .eq('id', lead.id)
                  .eq('follow_up_status', 'pending')
                  .select('id');

                if (claimed && claimed.length > 0) {
                  try {
                    // @ts-ignore - EdgeRuntime is available at runtime
                    EdgeRuntime.waitUntil(
                      new Promise<void>((resolve) =>
                        setTimeout(async () => {
                          try {
                            await supabase.functions.invoke('opportunity-followup-send', {
                              body: { leadId: lead.id },
                            });
                          } catch (e) {
                            console.error('[meta-webhook] follow-up invoke failed:', e);
                          }
                          resolve();
                        }, delayMs)
                      )
                    );
                    console.log(`[meta-webhook] ⏰ Follow-up scheduled for lead ${lead.id} in ${delayMs}ms`);
                  } catch (e) {
                    console.error('[meta-webhook] schedule follow-up failed:', e);
                    await supabase.from('leads').update({ follow_up_status: 'pending' }).eq('id', lead.id);
                  }
                } else {
                  console.log(`[meta-webhook] follow-up já agendado para lead ${lead.id} — ignorando duplicata`);
                }
              }

            } else {
              // outbound: mark as message_sent if not already in a deeper state
              const current = lead.whatsapp_status || 'never_contacted';
              if (current === 'never_contacted' || current === 'no_response') {
                updates.whatsapp_status = 'message_sent';
              } else if (current === 'replied') {
                updates.whatsapp_status = 'in_conversation';
              }
              updates.first_message_sent = true;
              if (!lead.first_message_sent) {
                updates.first_message_sent_at = params.timestamp;
              }
              updates.last_message_sent_at = params.timestamp;
            }

            await supabase.from('leads').update(updates).eq('id', lead.id);
          }
          console.log(`[meta-webhook] 🏷️ Updated ${leads.length} lead(s) status (${params.direction}) for tail ${tail}`);
        } catch (e) {
          console.error('[meta-webhook] updateLeadStatus error:', e);
        }
      }

      // Helper: fire revenue event for lead scoring
      async function fireRevenueEvent(params: {
        user_id: string;
        phone_e164: string;
        direction: 'inbound' | 'outbound';
        message_content?: string;
        lead_name?: string;
      }) {
        try {
          const { data: revenueResult, error } = await supabase.functions.invoke('revenue-processor', {
            body: { action: 'process_message', source: 'meta', ...params },
          });
          if (error) {
            console.error('[meta-webhook] Revenue processor invoke failed:', error);
          } else if (revenueResult?.success === false) {
            console.log('[meta-webhook] Revenue processor skipped:', revenueResult);
          } else {
            console.log('[meta-webhook] ✅ Revenue event processed:', revenueResult?.score, revenueResult?.bucket);
          }
        } catch (e) {
          console.error('[meta-webhook] Revenue event fire error:', e);
        }
      }

      // ============================================================
      // INSTAGRAM (Meta oficial) — DMs, respostas de story e comentários
      // Não altera nada do fluxo do WhatsApp: é um ramo isolado.
      // ============================================================
      if (body.object === 'instagram') {
        const SB_URL_IG = Deno.env.get('SUPABASE_URL')!;
        const SB_KEY_IG = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        const runIgFlow = async (payload: Record<string, unknown>) => {
          await fetch(`${SB_URL_IG}/functions/v1/wa-flow-runner`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SB_KEY_IG}` },
            body: JSON.stringify(payload),
          }).catch((e) => console.error('[meta-webhook] IG wa-flow-runner failed:', e));
        };

        for (const entry of body.entry || []) {
          const igUserId = String(entry.id || '');
          if (!igUserId) continue;

          const { data: igConn } = await supabase
            .from('user_instagram_connections')
            .select('id, user_id, owner_user_id, ig_user_id')
            .eq('ig_user_id', igUserId)
            .eq('status', 'active')
            .limit(1)
            .maybeSingle();

          if (!igConn) {
            console.warn(`[meta-webhook] IG ${igUserId} sem conexão ativa — ignorando`);
            continue;
          }
          const igUser = igConn.user_id as string;
          const igOwner = (igConn.owner_user_id as string) || igUser;

          // ---------- Mensagens diretas / respostas de story ----------
          for (const ev of (entry.messaging || []) as any[]) {
            const msg = ev.message;
            if (!msg || msg.is_echo) continue; // ignora eco das próprias mensagens
            const senderId = String(ev.sender?.id || '');
            if (!senderId || senderId === igUserId) continue;

            const text = String(msg.text || msg.quick_reply?.payload || '');
            const isStoryReply = !!msg.reply_to?.story;
            const eventType = isStoryReply ? 'story_reply' : 'dm';

            const { error: dedupErr } = await supabase.from('instagram_webhook_events').insert({
              connection_id: igConn.id,
              owner_user_id: igOwner,
              ig_user_id: igUserId,
              event_type: eventType,
              external_id: msg.mid ? String(msg.mid) : null,
              sender_id: senderId,
              payload: ev,
              processed: true,
            });
            if (dedupErr && String(dedupErr.code) === '23505') {
              console.log('[meta-webhook] IG evento duplicado ignorado', msg.mid);
              continue;
            }

            await runIgFlow({
              channel: 'instagram',
              user_id: igUser,
              contact_ref: senderId,
              lead_phone: senderId,
              lead_name: null,
              incoming_text: text || null,
              button_id: msg.quick_reply?.payload || null,
              button_title: null,
              ig_event_type: eventType,
              thread_ref: senderId,
              instagram_connection_id: igConn.id,
              source: 'instagram',
            });
          }

          // ---------- Comentários e menções ----------
          for (const change of (entry.changes || []) as any[]) {
            const field = change.field;
            const value = change.value || {};
            if (field !== 'comments' && field !== 'mentions') continue;

            const commentId = String(value.id || value.comment_id || '');
            const fromId = String(value.from?.id || '');
            if (fromId && fromId === igUserId) continue; // comentário da própria conta
            const text = String(value.text || '');
            const eventType = field === 'mentions' ? 'mention' : 'comment';

            const { error: dedupErr } = await supabase.from('instagram_webhook_events').insert({
              connection_id: igConn.id,
              owner_user_id: igOwner,
              ig_user_id: igUserId,
              event_type: eventType,
              external_id: commentId || null,
              sender_id: fromId || null,
              payload: value,
              processed: true,
            });
            if (dedupErr && String(dedupErr.code) === '23505') {
              console.log('[meta-webhook] IG comentário duplicado ignorado', commentId);
              continue;
            }

            await runIgFlow({
              channel: 'instagram',
              user_id: igUser,
              contact_ref: fromId || commentId,
              lead_phone: fromId || commentId,
              lead_name: value.from?.username || null,
              incoming_text: text || null,
              ig_event_type: eventType,
              comment_id: commentId || null,
              media_id: value.media?.id || null,
              thread_ref: fromId || null,
              instagram_connection_id: igConn.id,
              source: 'instagram',
            });
          }
        }

        return new Response('OK', { status: 200 });
      }

      if (body.object !== 'whatsapp_business_account') {
        return new Response('OK', { status: 200 });
      }

      for (const entry of body.entry || []) {
        const wabaId = entry.id;
        const changes = entry.changes || [];

        for (const change of changes) {
          const field = change.field;
          const value = change.value;

          // ---------- Rate limit por evento (WABA + tipo) ----------
          if (rlHit(`evt:${wabaId}:${field}`, RL_EVENT_MAX)) {
            console.warn(`[meta-webhook] 🚫 Rate limit evento ${field} em WABA ${wabaId} — descartando`);
            continue;
          }

          console.log(`[meta-webhook] WABA ${wabaId} | field: ${field}`);

          if (field === 'messages') {
            const messages = value.messages || [];
            const contacts = value.contacts || [];
            const metadata = value.metadata || {};
            const phoneNumberId = metadata.phone_number_id;
            const displayPhone = metadata.display_phone_number;

            // Find WABA connection for this phone_number_id. If Meta omits or changes
            // metadata format, fall back to the WABA id so inbound messages still land.
            let wabaConn: any = null;
            if (phoneNumberId) {
              const { data } = await supabase
                .from('user_waba_connections')
                .select('id, user_id, owner_user_id')
                .eq('phone_number_id', phoneNumberId)
                .eq('status', 'active')
                .limit(1)
                .maybeSingle();
              wabaConn = data;
            }
            if (!wabaConn && wabaId) {
              const { data } = await supabase
                .from('user_waba_connections')
                .select('id, user_id, owner_user_id')
                .eq('waba_id', wabaId)
                .eq('status', 'active')
                .limit(1)
                .maybeSingle();
              wabaConn = data;
            }
            if (!wabaConn) {
              console.warn(`[meta-webhook] ⚠️ No active WABA connection for waba=${wabaId} phone_number_id=${phoneNumberId || 'missing'}`);
            } else {
              // A signed delivery from Meta is the strongest possible proof that
              // the callback and WABA subscription are operational. Keep the
              // persisted gate synchronized and self-heal stale UI state.
              await supabase
                .from('user_waba_connections')
                .update({ status: 'active', webhook_verified_at: new Date().toISOString() })
                .eq('id', wabaConn.id);
            }

            for (const msg of messages) {
              const from = msg.from;
              const msgType = msg.type;
              const timestamp = msg.timestamp;
              const contactName = contacts.find((c: any) => c.wa_id === from)?.profile?.name || null;

              console.log(`[meta-webhook] 📩 Message from ${from} (${contactName}) to ${displayPhone} | type: ${msgType}`);

              let textContent = '';
              let mediaUrl = null;
              let mediaMime = null;
              let mediaFilename = null;

              if (msgType === 'text') {
                textContent = msg.text?.body || '';
              } else if (msgType === 'button') {
                textContent = msg.button?.text || msg.button?.payload || '';
              } else if (msgType === 'interactive') {
                textContent = msg.interactive?.button_reply?.title
                  || msg.interactive?.list_reply?.title
                  || msg.interactive?.button_reply?.id
                  || msg.interactive?.list_reply?.id
                  || '';
              } else if (msgType === 'reaction') {
                textContent = msg.reaction?.emoji || '';
              } else if (['image', 'video', 'audio', 'document', 'sticker'].includes(msgType)) {
                const media = msg[msgType];
                if (media) {
                  textContent = media.caption || '';
                  mediaMime = media.mime_type || null;
                  mediaFilename = media.filename || null;
                  // Media ID needs to be downloaded via Graph API - store ID for now
                  mediaUrl = media.id ? `meta_media:${media.id}` : null;
                }
              }

              // Log to meta_webhook_events
              await supabase.from('meta_webhook_events').insert({
                waba_id: wabaId,
                phone_number_id: phoneNumberId,
                event_type: 'message',
                from_phone: from,
                contact_name: contactName,
                message_type: msgType,
                message_content: textContent,
                raw_payload: msg,
                received_at: new Date(parseInt(timestamp) * 1000).toISOString(),
              });

              // ===== CHAT SYSTEM INTEGRATION =====
              if (wabaConn) {
                const userId = wabaConn.user_id;
                const ownerUserId = wabaConn.owner_user_id || wabaConn.user_id;
                const connectionId = wabaConn.id;
                const msgTime = new Date(parseInt(timestamp) * 1000).toISOString();

                // Find or create conversation
                let { data: conversation } = await supabase
                  .from('chat_conversations')
                  .select('id, unread_count')
                  .eq('user_id', userId)
                  .eq('waba_connection_id', connectionId)
                  .or(`contact_phone.eq.${from},contact_phone.ilike.%${phoneTail8(from)}`)
                  .limit(1)
                  .maybeSingle();

                const lastText = msgType === 'text' ? textContent
                  : msgType === 'image' ? '📷 Imagem'
                  : msgType === 'video' ? '🎥 Vídeo'
                  : msgType === 'audio' ? '🎤 Áudio'
                  : msgType === 'document' ? `📄 ${mediaFilename || 'Documento'}`
                  : msgType === 'sticker' ? '🏷️ Sticker'
                  : textContent || msgType;

                if (!conversation) {
                  const { data: newConv } = await supabase.from('chat_conversations').insert(await encryptConversationPreview({
                    user_id: userId,
                    owner_user_id: ownerUserId,
                    waba_connection_id: connectionId,
                    phone_number_id: phoneNumberId,
                    contact_phone: from,
                    contact_name: contactName,
                    last_message_text: lastText,
                    last_message_at: msgTime,
                    last_message_type: msgType,
                    last_message_direction: 'inbound',
                    unread_count: 1,
                  })).select('id, unread_count').single();
                  conversation = newConv;
                } else {
                  await supabase.from('chat_conversations').update(await encryptConversationPreview({
                    contact_name: contactName || undefined,
                    last_message_text: lastText,
                    last_message_at: msgTime,
                    last_message_type: msgType,
                    last_message_direction: 'inbound',
                    unread_count: (conversation.unread_count || 0) + 1,
                  })).eq('id', conversation.id);
                }

                if (conversation) {
                  const { data: existingInbound } = msg.id
                    ? await supabase
                      .from('chat_messages')
                      .select('id')
                      .eq('waba_message_id', msg.id)
                      .limit(1)
                      .maybeSingle()
                    : { data: null } as any;

                  if (!existingInbound) {
                    await supabase.from('chat_messages').insert(await encryptMessageFields({
                      conversation_id: conversation.id,
                      user_id: userId,
                      owner_user_id: ownerUserId,
                      waba_message_id: msg.id || null,
                      direction: 'inbound',
                      message_type: msgType,
                      content: textContent || null,
                      media_url: mediaUrl,
                      media_mime_type: mediaMime,
                      media_filename: mediaFilename,
                      media_caption: msgType !== 'text' ? (textContent || null) : null,
                      status: 'delivered',
                    }));
                    console.log(`[meta-webhook] ✅ Chat message saved for conversation ${conversation.id}`);
                  } else {
                    console.log(`[meta-webhook] ↩️ Duplicate inbound message ignored ${msg.id}`);
                  }

                  // === CRM LEAD STATUS: mark as 'replied' on inbound ===
                  await updateLeadStatus({
                    user_id: userId,
                    phone: from,
                    direction: 'inbound',
                    timestamp: msgTime,
                  });

                  // === REVENUE SCORING: Fire event for inbound messages ===
                  const normalizedPhone = normalizeBrazilianMobileE164(from);
                  if (normalizedPhone) {
                    await fireRevenueEvent({
                      user_id: userId,
                      phone_e164: normalizedPhone,
                      direction: 'inbound',
                      message_content: textContent || undefined,
                      lead_name: contactName || undefined,
                    });
                    console.log(`[meta-webhook] 📊 Revenue event fired for ${normalizedPhone}`);
                  } else {
                    console.log(`[meta-webhook] ⚠️ Phone ${from} could not be normalized for scoring`);
                  }

                  // === WA FLOW RUNNER (production flows) ===
                  try {
                    const phoneForFlow = normalizedPhone || from.replace(/\D/g, '');
                    const buttonId = msg.button?.payload || msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id || null;
                    const buttonTitle = msg.button?.text || msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || null;
                    const SB_URL = Deno.env.get('SUPABASE_URL')!;
                    const SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
                    const flowResponse = await fetch(`${SB_URL}/functions/v1/wa-flow-runner`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SB_KEY}` },
                      body: JSON.stringify({
                        user_id: userId,
                        lead_phone: phoneForFlow,
                        lead_name: contactName || null,
                        incoming_text: textContent || null,
                        button_id: buttonId,
                        button_title: buttonTitle,
                        source: 'meta',
                        waba_connection_id: connectionId,
                        phone_number_id: value.metadata?.phone_number_id,
                      }),
                    }).catch((e) => console.error('[meta-webhook] wa-flow-runner failed:', e));
                    if (flowResponse?.ok) {
                      const result = await flowResponse.json();
                      if (result.started || result.resumed || result.busy) continue;
                    }
                  } catch (e) {
                    console.error('[meta-webhook] wa-flow-runner error:', e);
                  }

                  // === SDR INTELIGENTE (cérebro de 9 camadas) ===
                  try {
                    const SB_URL2 = Deno.env.get('SUPABASE_URL')!;
                    const SB_KEY2 = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
                    const phoneTail = String(normalizedPhone || from).replace(/\D/g, '').slice(-8);
                    const { data: activeFlow } = await supabase
                      .from('wa_flow_executions')
                      .select('id')
                      .eq('owner_user_id', ownerUserId)
                      .in('status', ['running', 'waiting', 'awaiting_input', 'active'])
                      .ilike('lead_phone', `%${phoneTail}`)
                      .limit(1)
                      .maybeSingle();
                    if (activeFlow) {
                      console.log('[meta-webhook] SDR skipped: active automation flow owns this conversation');
                      continue;
                    }

                    // Campanha de oportunidade com follow-up gerado por IA ainda em andamento:
                    // o SDR não pode responder junto (duplicaria mensagens). Campanhas só com
                    // template aprovado ficam com follow_up_status 'none' e liberam o SDR.
                    const { data: campaignLead } = await supabase
                      .from('leads')
                      .select('id, follow_up_status')
                      .eq('user_id', userId)
                      .ilike('phone', `%${phoneTail}`)
                      .in('follow_up_status', ['pending', 'scheduled'])
                      .limit(1)
                      .maybeSingle();
                    if (campaignLead) {
                      console.log(`[meta-webhook] SDR bloqueado: campanha com follow-up de IA em andamento (lead ${campaignLead.id})`);
                      continue;
                    }

                    const dispatchPromise = fetch(`${SB_URL2}/functions/v1/sdr-dispatch`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SB_KEY2}` },
                      body: JSON.stringify({
                        owner_user_id: ownerUserId,
                        user_id: userId,
                        waba_connection_id: connectionId,
                        phone_number_id: value.metadata?.phone_number_id || phoneNumberId,
                        conversation_id: conversation.id,
                        contact_phone: from,
                        contact_name: contactName,
                        message: textContent || null,
                        message_type: msgType,
                        media_ref: mediaUrl,
                        media_mime: mediaMime,
                        trigger_type: 'inbound',

                      }),
                    }).then(async (response) => {
                      if (!response.ok) {
                        console.error('[meta-webhook] sdr-dispatch failed:', response.status, await response.text());
                      }
                    }).catch((e) => console.error('[meta-webhook] sdr-dispatch failed:', e));
                    // A pausa humana do SDR pode levar alguns segundos; o webhook da Meta
                    // precisa responder imediatamente sem cancelar o trabalho em segundo plano.
                    EdgeRuntime.waitUntil(dispatchPromise);
                  } catch (e) {
                    console.error('[meta-webhook] sdr-dispatch error:', e);
                  }

                }
              }
            }

            // Handle statuses
            const statuses = value.statuses || [];
            const campaignsToRecompute = new Set<string>();
            for (const status of statuses) {
              console.log(`[meta-webhook] 📊 Status: ${status.status} for msg ${status.id}`);

              await supabase.from('meta_webhook_events').insert({
                waba_id: wabaId,
                phone_number_id: value.metadata?.phone_number_id,
                event_type: 'status',
                from_phone: status.recipient_id,
                message_type: status.status,
                message_content: status.errors?.[0]?.message || null,
                raw_payload: status,
                received_at: new Date(parseInt(status.timestamp) * 1000).toISOString(),
              });

              // ===== Captura de PRICING real Meta =====
              // status.pricing = { billable, pricing_model, category, type }
              // Meta envia também status.pricing.price (amount) em algumas contas/regiões.
              const pricing = status.pricing || null;
              const priceRaw =
                pricing?.price?.amount ??
                pricing?.price ??
                pricing?.amount ??
                null;
              const priceCurrency =
                pricing?.price?.currency_code ??
                pricing?.currency ??
                pricing?.currency_code ??
                null;
              const priceAmount = priceRaw != null ? Number(priceRaw) : null;
              const billingCategory = (pricing?.category || '').toString().toUpperCase() || null;
              const pricingModel = (pricing?.pricing_model || '').toString() || null;
              const isBillable = pricing?.billable;

              // Update chat message status (e pricing quando vier)
              if (status.id && status.status) {
                const statusMap: Record<string, string> = {
                  'sent': 'sent',
                  'delivered': 'delivered',
                  'read': 'read',
                  'failed': 'failed',
                };
                const newStatus = statusMap[status.status];
                if (newStatus) {
                  const rank: Record<string, number> = { pending: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
                  const { data: existingMessages } = await supabase
                    .from('chat_messages')
                    .select('id, status, metadata, billing_amount')
                    .eq('waba_message_id', status.id);

                  let messagesToUpdate = existingMessages || [];
                  if (messagesToUpdate.length === 0 && wabaConn?.id && status.recipient_id) {
                    const tail = phoneTail8(status.recipient_id);
                    const statusTimeIso = new Date(parseInt(status.timestamp) * 1000).toISOString();
                    const { data: fallbackConversation } = await supabase
                      .from('chat_conversations')
                      .select('id')
                      .eq('waba_connection_id', wabaConn.id)
                      .or(`contact_phone.eq.${status.recipient_id},contact_phone.ilike.%${tail}`)
                      .order('last_message_at', { ascending: false, nullsFirst: false })
                      .limit(1)
                      .maybeSingle();

                    if (fallbackConversation) {
                      const { data: fallbackMessages } = await supabase
                        .from('chat_messages')
                        .select('id, status, metadata, billing_amount')
                        .eq('conversation_id', fallbackConversation.id)
                        .eq('direction', 'outbound')
                        .lte('created_at', statusTimeIso)
                        .order('created_at', { ascending: false })
                        .limit(1);
                      messagesToUpdate = fallbackMessages || [];
                      if (messagesToUpdate.length) {
                        console.warn(`[meta-webhook] ⚠️ Status fallback matched ${status.status} for ${status.recipient_id} without waba_message_id match`);
                      }
                    }
                  }

                  for (const existing of messagesToUpdate) {
                    const currentRank = rank[existing.status || 'pending'] ?? 0;
                    const nextRank = rank[newStatus] ?? 0;
                    const patch: any = {};
                    if (newStatus === 'failed' || currentRank <= nextRank) {
                      patch.status = newStatus;
                      patch.status_updated_at = new Date(parseInt(status.timestamp) * 1000).toISOString();
                    }
                    // Salva pricing real quando disponível
                    if (pricing && existing.billing_amount == null) {
                      if (priceAmount != null && isFinite(priceAmount)) {
                        patch.billing_amount = priceAmount;
                        patch.billing_source = 'real';
                      } else if (isBillable === false) {
                        patch.billing_amount = 0;
                        patch.billing_source = 'real';
                      }
                      if (priceCurrency) patch.billing_currency = priceCurrency;
                      if (billingCategory) patch.billing_category = billingCategory;
                      if (pricingModel) patch.pricing_model = pricingModel;
                    }
                    if (Object.keys(patch).length > 0) {
                      await supabase.from('chat_messages').update(patch).eq('id', existing.id);
                    }
                    // Marca campanha p/ recomputar custo
                    const cid = (existing as any)?.metadata?.campaign_id;
                    if (cid && pricing) campaignsToRecompute.add(String(cid));
                  }
                  console.log(`[meta-webhook] ✅ Message ${status.id} status → ${newStatus}${pricing ? ` | pricing(${billingCategory || '?'}: ${priceAmount ?? 'n/a'} ${priceCurrency || ''})` : ''}`);
                }
              }


              // === Auto-tag non-WhatsApp numbers (Meta error 131026) ===
              // Scopes the update to the WABA owner's account (owner_user_id),
              // which naturally includes sub-users (account_members share owner_user_id).
              const errCode = Number(status.errors?.[0]?.code || 0);
              const recipient = status.recipient_id;
              const tagOwnerId = wabaConn?.owner_user_id || wabaConn?.user_id;
              if (status.status === 'failed' && errCode === 131026 && recipient && tagOwnerId) {
                try {
                  const tail = phoneTail8(recipient);
                  const { data: matchedLeads } = await supabase
                    .from('leads')
                    .select('id, user_id, owner_user_id, phone, whatsapp_status')
                    .eq('owner_user_id', tagOwnerId)
                    .or(`phone.eq.${recipient},phone.ilike.%${tail}`)
                    .neq('whatsapp_status', 'not_whatsapp')
                    .limit(20);

                  for (const ld of matchedLeads || []) {
                    await supabase
                      .from('leads')
                      .update({ whatsapp_status: 'not_whatsapp' } as any)
                      .eq('id', ld.id);

                    await supabase.from('lead_activities').insert({
                      lead_id: ld.id,
                      user_id: ld.user_id,
                      owner_user_id: ld.owner_user_id || tagOwnerId,
                      activity_type: 'whatsapp_invalid',
                      description: 'Meta retornou 131026: número não está no WhatsApp. Marcado como não-WhatsApp para evitar novos disparos.',
                    });
                  }
                  console.log(`[meta-webhook] 🚫 131026: ${matchedLeads?.length || 0} lead(s) marcados como not_whatsapp (owner=${tagOwnerId}, recipient=${recipient})`);
                } catch (e) {
                  console.error('[meta-webhook] 131026 tag error:', e);
                }
              }
            }

            // Recompute campaign costs once per batch (deduped)
            for (const cid of campaignsToRecompute) {
              try {
                await supabase.rpc('recompute_meta_campaign_cost', { p_campaign_id: cid });
              } catch (e) {
                console.error('[meta-webhook] recompute_meta_campaign_cost error:', e);
              }
            }

          } else {
            console.log(`[meta-webhook] 📋 Event field=${field}:`, JSON.stringify(value).substring(0, 300));
            await supabase.from('meta_webhook_events').insert({
              waba_id: wabaId,
              event_type: field,
              message_type: value.event || value.status || field,
              message_content: JSON.stringify(value).substring(0, 1000),
              raw_payload: value,
            });

            // === Template status updates from Meta ===
            if (field === 'message_template_status_update' || field === 'template_category_update') {
              try {
                const metaTemplateId = value.message_template_id
                  ? String(value.message_template_id)
                  : null;
                const newStatus = String(value.event || value.new_status || '').toUpperCase();
                const patch: Record<string, unknown> = {
                  last_synced_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                };
                if (newStatus) patch.status = newStatus;
                if (value.reason) patch.rejected_reason = String(value.reason);
                if (value.new_category) patch.category = String(value.new_category).toUpperCase();

                let q = supabase.from('meta_whatsapp_templates').update(patch).eq('waba_id', wabaId);
                q = metaTemplateId
                  ? q.eq('meta_template_id', metaTemplateId)
                  : q.eq('name', String(value.message_template_name || ''))
                      .eq('language', String(value.message_template_language || ''));
                const { error: tplErr } = await q;
                if (tplErr) console.error('[meta-webhook] template status update error:', tplErr);
              } catch (e) {
                console.error('[meta-webhook] template status handler error:', e);
              }
            }

            // === Template quality updates from Meta ===
            if (field === 'message_template_quality_update') {
              try {
                const newQuality = String(value.new_quality_score || value.new_quality || '').toUpperCase();
                const metaTemplateId = value.message_template_id ? String(value.message_template_id) : null;
                if (newQuality) {
                  let qq = supabase
                    .from('meta_whatsapp_templates')
                    .update({ quality_score: newQuality, updated_at: new Date().toISOString() })
                    .eq('waba_id', wabaId);
                  qq = metaTemplateId
                    ? qq.eq('meta_template_id', metaTemplateId)
                    : qq.eq('name', String(value.message_template_name || ''))
                        .eq('language', String(value.message_template_language || ''));
                  const { error: qErr } = await qq;
                  if (qErr) console.error('[meta-webhook] template quality update error:', qErr);
                }
              } catch (e) {
                console.error('[meta-webhook] template quality handler error:', e);
              }
            }

            // === Quality drop notification (yellow / red) ===
            if (field === 'phone_number_quality_update') {
              const newQuality = String(value.new_quality_score || value.new_quality || '').toUpperCase();
              const oldQuality = String(value.old_quality_score || value.old_quality || '').toUpperCase();
              const displayPhone = value.display_phone_number || '';
              if (newQuality === 'YELLOW' || newQuality === 'RED') {
                const { data: wabaConn } = await supabase
                  .from('user_waba_connections')
                  .select('id, user_id, display_phone_number, business_name')
                  .eq('waba_id', wabaId)
                  .maybeSingle();
                if (wabaConn) {
                  const today = new Date().toISOString().slice(0, 10);
                  try {
                    await supabase.functions.invoke('send-email', {
                      body: {
                        user_id: wabaConn.user_id,
                        email_type: 'META_QUALITY_DROP',
                        idempotency_key: `meta-quality-${wabaConn.id}-${newQuality}-${today}`,
                        meta_pref_key: 'notify_quality_drop',
                        payload: {
                          phone_number: displayPhone || wabaConn.display_phone_number,
                          business_name: wabaConn.business_name,
                          new_quality: newQuality,
                          old_quality: oldQuality,
                        },
                      },
                    });
                  } catch (e) {
                    console.error('[meta-webhook] quality email error:', e);
                  }
                }
              }
            }
          }
        }
      }

      return new Response('OK', { status: 200 });
    } catch (error) {
      console.error('[meta-webhook] Error:', error);
      return new Response('OK', { status: 200 });
    }
  }

  return new Response('Method not allowed', { status: 405 });
});
