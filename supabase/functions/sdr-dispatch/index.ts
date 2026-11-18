import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const DispatchBody = z.object({
  owner_user_id: z.string().min(1).max(100), user_id: z.string().min(1).max(100).optional(),
  waba_connection_id: z.string().min(1).max(100), conversation_id: z.string().min(1).max(100).optional().nullable(),
  contact_phone: z.string().regex(/^\d{8,15}$/), contact_name: z.string().max(255).optional().nullable(),
  message: z.string().max(16000).optional().nullable(), message_type: z.string().max(40).optional(),
  media_ref: z.string().max(4000).optional().nullable(), media_mime: z.string().max(100).optional().nullable(),
  phone_number_id: z.string().max(100).optional().nullable(),
  trigger_type: z.enum(["inbound", "flow", "followup", "queued_inbound", "prospect", "reactivate"]).default("inbound"),
  agent_id: z.string().max(100).optional(), session_id: z.string().max(100).optional(),
  flow_execution_id: z.string().max(100).optional(), flow_node_id: z.string().max(100).optional(),
});

export function activationAllowed(activation: string[], trigger: string, flowSession: boolean, approachReply = false): boolean {
  if (trigger === "flow") return true;
  if (activation.includes("after_flow")) return flowSession && ["inbound", "followup", "queued_inbound"].includes(trigger);
  if (flowSession && trigger === "inbound") return true;
  return trigger !== "inbound" || activation.includes("inbound_all") || activation.includes("first_only") || (activation.includes("approach_reply") && approachReply);
}

// Message protection and session rules stay in this deployable entrypoint.
const PREFIX = "enc:v1:";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
let keyPromise: Promise<CryptoKey> | null = null;

function key() {
  if (keyPromise) return keyPromise;
  const secret = Deno.env.get("WIIZE_MESSAGE_ENCRYPTION_KEY");
  if (!secret || secret.length < 32) throw new Error("Message encryption is unavailable");
  keyPromise = crypto.subtle.digest("SHA-256", encoder.encode(secret)).then((raw) =>
    crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"])
  );
  return keyPromise;
}

function decode(value: string): ArrayBuffer {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)).buffer;
}

function encode(value: Uint8Array) {
  let result = "";
  for (let i = 0; i < value.length; i += 0x8000) result += String.fromCharCode(...value.subarray(i, i + 0x8000));
  return btoa(result);
}

async function encrypt(value: unknown): Promise<string | null> {
  if (typeof value !== "string" || !value) return null;
  if (value.startsWith(PREFIX)) return value;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), encoder.encode(value));
  return `${PREFIX}${encode(iv)}:${encode(new Uint8Array(encrypted))}`;
}

async function decrypt(value: unknown): Promise<string | null> {
  if (typeof value !== "string") return null;
  if (!value.startsWith(PREFIX)) return value;
  const parts = value.slice(PREFIX.length).split(":");
  if (parts.length !== 2) throw new Error("Invalid encrypted message format");
  try {
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(parts[0]) }, await key(), decode(parts[1]));
    return decoder.decode(plaintext);
  } catch {
    throw new Error("Encrypted message could not be authenticated");
  }
}

export async function encryptMessageFields<T extends Record<string, unknown>>(row: T) {
  return { ...row, content: await encrypt(row.content), media_caption: await encrypt(row.media_caption) };
}

export async function decryptMessageFields<T extends Record<string, unknown>>(row: T) {
  return { ...row, content: await decrypt(row.content), media_caption: await decrypt(row.media_caption) };
}

export async function encryptConversationPreview<T extends Record<string, unknown>>(row: T) {
  return "last_message_text" in row ? { ...row, last_message_text: await encrypt(row.last_message_text) } : row;
}
export function canResumeSession(session: { status: string; closed_reason?: string | null }, objective: string, trigger = "inbound"): boolean {
  if (objective === "suporte" && ["inbound", "flow"].includes(trigger) &&
    ["won", "closed"].includes(session.status) && session.closed_reason === "objective_completed") return true;
  if (session.status === "active") return true;
  return objective === "recuperacao" && session.status === "closed" &&
    !["explicit_rejection", "lead_refused", "explicit_opt_out"].includes(session.closed_reason ?? "");
}

export function firstContactOnly(activation: string[], replies: number): boolean {
  return !activation.includes("inbound_all") && activation.includes("first_only") && replies > 0;
}

const META_API_VERSION = Deno.env.get("META_API_VERSION") ?? "v25.0";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const BR_TZ_OFFSET = -3; // America/Sao_Paulo

function nowInBrazil() {
  const now = new Date();
  return new Date(now.getTime() + BR_TZ_OFFSET * 60 * 60 * 1000);
}

function isWithinSchedule(schedule: any): boolean {
  if (!schedule || schedule.mode !== "custom") return true;
  const d = nowInBrazil();
  const day = d.getUTCDay();
  const days: number[] = Array.isArray(schedule.days) ? schedule.days.map(Number) : [];
  if (days.length && !days.includes(day)) return false;
  const start = String(schedule.start || "00:00");
  const end = String(schedule.end || "23:59");
  const cur = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  return cur >= start && cur <= end;
}

function nextScheduleOpening(schedule: any): string {
  const now = nowInBrazil();
  const days: number[] = Array.isArray(schedule?.days) && schedule.days.length
    ? schedule.days.map(Number)
    : [1, 2, 3, 4, 5];
  const [hours, minutes] = String(schedule?.start || "08:30").split(":").map(Number);
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidateLocal = new Date(Date.UTC(
      now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset, hours || 0, minutes || 0,
    ));
    if (!days.includes(candidateLocal.getUTCDay())) continue;
    if (candidateLocal.getTime() <= now.getTime()) continue;
    return new Date(candidateLocal.getTime() - BR_TZ_OFFSET * 60 * 60 * 1000).toISOString();
  }
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
}

function responseDelayMs(agent: any, inbound: string, outbound: string, triggerType: string) {
  if (triggerType === "followup") return 0;
  const mode = agent.triggers?.reply_delay ?? "smart";
  if (mode === "immediate") return 0;
  if (mode === "30s") return 30_000;
  if (mode === "1min") return 60_000;
  if (mode === "custom") return Math.min(300, Math.max(0, Number(agent.triggers?.reply_delay_custom_seconds) || 0)) * 1_000;
  const readingMs = Math.min(30_000, Math.max(8_000, inbound.trim().length * 45));
  const typingMs = Math.min(45_000, Math.max(5_000, outbound.trim().length * 55));
  return readingMs + typingMs;
}

export function isOptOutMessage(value: unknown, support = false) {
  const text = String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (support && /^(cancelar|remover)\s+\S/.test(text) && !/\b(contato|numero|mensagen|envio)\b/.test(text)) return false;
  return /^(pare|stop|sair|cancelar|descadastrar|remover)(\b|$)/.test(text) ||
    /\b(nao quero mais|nao me envie|nao mandar mais|remova meu numero|retire meu contato|pare de mandar|pare de enviar)\b/.test(text);
}

export function isExplicitRejection(value: unknown, support = false) {
  const text = String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (support) return /\b(pode encerrar|nao preciso de (?:mais )?(?:ajuda|atendimento)|nao quero (?:mais )?(?:ajuda|atendimento))\b/.test(text);
  return /\b(nao tenho interesse|nao estou interessado|nao quero contratar|nao quero comprar|nao preciso disso|sem interesse|pode encerrar)\b/.test(text);
}

export async function handleDispatch(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // Apenas chamadas internas (webhook / cron) com service role key
  const token = req.headers.get("Authorization")?.replace("Bearer ", "").trim();
  if (token !== SERVICE_KEY) return json({ error: "Unauthorized" }, 401);

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  try {
    const parsed = DispatchBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Dados de chamada do SDR inválidos" }, 400);
    const body = parsed.data;
    const {
      owner_user_id,
      user_id,
      waba_connection_id,
      conversation_id,
      contact_phone,
      contact_name,
      message,
      message_type,
      media_ref,
      media_mime,
      trigger_type = "inbound",
    } = body || {};

    const { data: connection, error: connectionError } = await supabase.from("user_waba_connections")
      .select("access_token, phone_number_id, provider, evolution_instance_name, owner_user_id, user_id, status")
      .eq("id", waba_connection_id).maybeSingle();
    if (connectionError || !connection || (connection.owner_user_id || connection.user_id) !== owner_user_id) {
      return json({ error: "Conexão não pertence à conta" }, 403);
    }
    const phone_number_id = connection.phone_number_id;
    if (user_id && user_id !== owner_user_id) {
      const { data: member } = await supabase.from("profiles").select("parent_owner_id").eq("id", user_id).maybeSingle();
      if (member?.parent_owner_id !== owner_user_id) return json({ error: "Usuário não pertence à conta" }, 403);
    }
    if (conversation_id) {
      const { data: conversation } = await supabase.from("chat_conversations")
        .select("owner_user_id,waba_connection_id,contact_phone").eq("id", conversation_id).maybeSingle();
      if (!conversation || conversation.owner_user_id !== owner_user_id || conversation.waba_connection_id !== waba_connection_id ||
          String(conversation.contact_phone).replace(/\D/g, "") !== contact_phone) {
        return json({ error: "Conversa não pertence à conta ou ao contato" }, 403);
      }
    }
    let flowContext: Record<string, unknown> | null = null;
    if (trigger_type === "flow") {
      if (!body.agent_id || !body.flow_execution_id || !body.flow_node_id) return json({ error: "Chamada de fluxo incompleta" }, 400);
      const { data: execution } = await supabase.from("wa_flow_executions").select("*").eq("id", body.flow_execution_id).maybeSingle();
      const { data: node } = await supabase.from("wa_flow_nodes").select("flow_id,node_type,config").eq("id", body.flow_node_id).maybeSingle();
      const { data: flow } = execution ? await supabase.from("wa_automation_flows").select("owner_user_id,user_id,waba_connection_id").eq("id", execution.flow_id).maybeSingle() : { data: null };
      if (!execution || !node || !flow || execution.owner_user_id !== owner_user_id || (flow.owner_user_id || flow.user_id) !== owner_user_id ||
          flow.waba_connection_id !== waba_connection_id || execution.channel !== "whatsapp" || execution.status !== "running" ||
          String(execution.lead_phone).replace(/\D/g, "") !== contact_phone || execution.current_node_id !== body.flow_node_id ||
          node.flow_id !== execution.flow_id || !["ai_agent", "sdr"].includes(node.node_type) || node.config?.sdr_agent_id !== body.agent_id) {
        return json({ error: "O fluxo não chegou a este SDR ou os dados não pertencem à conta" }, 403);
      }
      flowContext = { execution_id: execution.id, node_id: body.flow_node_id, flow_id: execution.flow_id,
        collected: execution.collected_data || {}, entry: execution.entry_data || {}, history: execution.node_history || [] };
    } else {
      const { data: activeFlow, error: flowError } = await supabase.from("wa_flow_executions").select("id")
        .eq("owner_user_id", owner_user_id).eq("channel", "whatsapp").eq("lead_phone", contact_phone)
        .in("status", ["active", "running", "waiting", "awaiting_input"]).limit(1).maybeSingle();
      if (flowError || activeFlow) return json({ skipped: "fluxo em andamento controla a conversa", sent: 0 });
    }

    // Mensagem de voz do lead: transcreve o áudio para o cérebro do SDR entender e responder
    let inboundMessage: string = message || "";
    let audioTranscript: string | null = null;
    let audioTranscriptionFailed = false;
    if (!inboundMessage && message_type === "audio" && typeof media_ref === "string" && media_ref) {
      try {
        const trRes = await fetch(`${SUPABASE_URL}/functions/v1/transcribe-audio`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
          body: JSON.stringify({
            audio_url: media_ref,
            audio_mime: media_mime || null,
            connection_id: waba_connection_id,
          }),
        });
        if (trRes.ok) {
          const trJson = await trRes.json();
          inboundMessage = String(trJson?.text || "").trim();
          console.log("[sdr-dispatch] áudio transcrito:", inboundMessage.slice(0, 120));
        } else {
          console.error("[sdr-dispatch] transcrição falhou:", trRes.status, await trRes.text());
        }
      } catch (err) {
        console.error("[sdr-dispatch] erro ao transcrever áudio:", err);
      }
      if (!inboundMessage) {
        // Não bloqueia a conversa: o cérebro responde pedindo o texto e tudo fica visível no chat
        inboundMessage = "[o lead enviou um áudio que não pôde ser transcrito]";
        audioTranscriptionFailed = true;
      } else {
        audioTranscript = inboundMessage;
      }
    }


    if (!owner_user_id || !waba_connection_id || !contact_phone) {
      return json({ error: "Campos obrigatórios ausentes" }, 400);
    }

    // 0) Garante uma conversa para que TUDO que o SDR falar fique visível no chat
    const phoneTail = String(contact_phone).replace(/\D/g, "").slice(-8);
    let convId: string | null = conversation_id || null;
    if (!convId) {
      const { data: existingConv } = await supabase
        .from("chat_conversations")
        .select("id")
        .eq("owner_user_id", owner_user_id)
        .eq("waba_connection_id", waba_connection_id)
        .or(`contact_phone.eq.${contact_phone},contact_phone.ilike.%${phoneTail}`)
        .limit(1)
        .maybeSingle();
      if (existingConv?.id) {
        convId = existingConv.id;
      } else {
        const { data: newConv } = await supabase
          .from("chat_conversations")
          .insert({
            user_id: user_id || owner_user_id,
            owner_user_id,
            waba_connection_id,
            phone_number_id: phone_number_id || null,
            contact_phone,
            contact_name: contact_name || null,
          })
          .select("id")
          .maybeSingle();
        convId = newConv?.id || null;
      }
    }

    // Transcrição do áudio do lead vira texto visível no chat
    if (convId && (audioTranscript || audioTranscriptionFailed)) {
      const { data: lastAudio } = await supabase
        .from("chat_messages")
        .select("id")
        .eq("conversation_id", convId)
        .eq("direction", "inbound")
        .eq("message_type", "audio")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lastAudio?.id) {
        const encryptedTranscript = await encryptMessageFields({
          content: audioTranscript ? `🎤 ${audioTranscript}` : "🎤 Áudio recebido (não foi possível transcrever)",
          media_caption: null,
        });
        await supabase
          .from("chat_messages")
          .update({ content: encryptedTranscript.content })
          .eq("id", lastAudio.id);
      }
    }

    // 1) Encontrar SDR ativo responsável por este número
    const { data: agents, error: agentsError } = await supabase
      .from("sdr_agents")
      .select("*")
      .eq("owner_user_id", owner_user_id)
      .eq("status", "active");

    if (agentsError) throw new Error(`Não foi possível consultar o SDR: ${agentsError.message}`);

    const { data: routedSession } = await supabase.from("sdr_sessions").select("*")
      .eq("owner_user_id", owner_user_id).eq("waba_connection_id", waba_connection_id).eq("phone", contact_phone)
      .in("status", ["active", "follow_up"])
      .order("updated_at", { ascending: false }).limit(1).maybeSingle();
    const selectedId = body.agent_id || routedSession?.agent_id;
    let approachReply = false;
    if (trigger_type === "inbound" && convId) {
      const { data: approachedLead } = await supabase.from("leads").select("first_message_sent,first_message_sent_at")
        .or(`owner_user_id.eq.${owner_user_id},user_id.eq.${owner_user_id}`).eq("phone", contact_phone)
        .eq("first_message_sent", true).limit(1).maybeSingle();
      if (approachedLead) {
        const { data: outbound } = await supabase.from("chat_messages").select("id")
          .eq("conversation_id", convId).eq("direction", "outbound").in("status", ["sent", "delivered", "read"])
          .limit(1).maybeSingle();
        approachReply = Boolean(outbound);
      }
    }
    const agent = (agents || []).find((a: any) => (a.whatsapp_number_ids || []).includes(waba_connection_id) &&
      (selectedId ? a.id === selectedId : activationAllowed(a.triggers?.activation || ["inbound_all"], trigger_type, false, approachReply)));
    if (!agent) {
      console.log(`[sdr-dispatch] nenhum SDR ativo vinculado à conexão ${waba_connection_id}`);
      return json({ skipped: "nenhum SDR ativo para este número" });
    }

    // MOTOR DE ELEGIBILIDADE (backend, fail-closed): valida origem do lead,
    // exclusões de CRM/clientes/responsável humano e bloqueios de sessão
    // (pausa, opt-out, handoff, encerramento) antes de qualquer processamento.
    // A IA nunca participa dessa decisão.
    const { data: eligibility, error: eligibilityError } = await supabase.rpc("sdr_check_eligibility", {
      p_agent_id: agent.id,
      p_phone: contact_phone,
      p_trigger: trigger_type,
    });
    if (eligibilityError) {
      // Falha na verificação: não responder (fail-closed) e registrar para diagnóstico.
      console.error("[sdr-dispatch] elegibilidade indisponível:", eligibilityError.message);
      return json({ skipped: "verificação de elegibilidade indisponível", sent: 0 });
    }
    if (eligibility?.eligible !== true) {
      await supabase.from("sdr_eligibility_log").insert({
        owner_user_id,
        agent_id: agent.id,
        phone: contact_phone,
        lead_id: eligibility?.lead_id ?? null,
        eligible: false,
        reason: String(eligibility?.reason ?? "unknown"),
        details: { trigger_type, origin: eligibility?.origin ?? null },
      });
      console.log(`[sdr-dispatch] contato inelegível: ${eligibility?.reason} (${contact_phone})`);
      return json({ skipped: `elegibilidade: ${eligibility?.reason}`, sent: 0 });
    }

    const tail = String(contact_phone).replace(/\D/g, "").slice(-8);
    if (["inbound", "flow"].includes(trigger_type) && isOptOutMessage(inboundMessage, agent.objective === "suporte")) {
      const { data: existingOptOut } = await supabase
        .from("sdr_sessions")
        .select("id")
        .eq("agent_id", agent.id)
        .ilike("phone", `%${tail}`)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existingOptOut) {
        await supabase.from("sdr_sessions").update({
          status: "opted_out",
          next_followup_at: null,
          closed_reason: "explicit_opt_out",
        }).eq("id", existingOptOut.id);
      } else {
        await supabase.from("sdr_sessions").insert({
          agent_id: agent.id,
          owner_user_id,
          user_id: user_id || owner_user_id,
          phone: contact_phone,
          contact_name: contact_name || null,
          conversation_id: convId,
          waba_connection_id,
          phone_number_id: phone_number_id || null,
          status: "opted_out",
          closed_reason: "explicit_opt_out",
        });
      }
      return json({ ok: true, opted_out: true, sent: 0 });
    }
    if (["inbound", "flow"].includes(trigger_type) && isExplicitRejection(inboundMessage, agent.objective === "suporte")) {
      await supabase
        .from("sdr_sessions")
        .update({ status: "closed", next_followup_at: null, closed_reason: "explicit_rejection" })
        .eq("agent_id", agent.id)
        .ilike("phone", `%${tail}`);
      return json({ ok: true, rejected: true, sent: 0 });
    }

    // Bloqueio de concorrência com campanhas de oportunidade que enviam um follow-up
    // gerado por IA depois da resposta ao template. Enquanto esse envio estiver pendente
    // ou agendado, o SDR não responde para não duplicar mensagens no mesmo contato.
    // Campanhas apenas com template aprovado não marcam follow-up e não bloqueiam nada.
    if (["inbound", "flow"].includes(trigger_type)) {
      const { data: campaignLead } = await supabase
        .from("leads")
        .select("id, follow_up_status")
        .or(`owner_user_id.eq.${owner_user_id},user_id.eq.${owner_user_id}`)
        .ilike("phone", `%${tail}`)

        .in("follow_up_status", ["pending", "scheduled"])
        .limit(1)
        .maybeSingle();
      if (campaignLead) {
        console.log(`[sdr-dispatch] bloqueado: campanha com follow-up de IA em andamento (lead ${campaignLead.id})`);
        return json({ skipped: "campanha com follow-up de IA em andamento" });
      }
    }




    const activation: string[] = Array.isArray(agent.triggers?.activation) ? agent.triggers.activation : ["inbound_all"];
    const flowSession = Boolean(routedSession?.agent_id === agent.id && routedSession?.memory?.flow_context);
    if (!activationAllowed(activation, trigger_type, flowSession, approachReply || routedSession?.agent_id === agent.id)) {
      return json({ skipped: "gatilho inbound não habilitado" });
    }
    if (trigger_type === "followup" && agent.triggers?.outbound_followup === false) {
      return json({ skipped: "follow-up automático desabilitado" });
    }
    if (trigger_type === "prospect" && agent.triggers?.outbound_prospect === false) {
      return json({ skipped: "prospecção automática desabilitada" });
    }
    if (trigger_type === "reactivate" && agent.triggers?.outbound_reactivate === false) {
      return json({ skipped: "reativação automática desabilitada" });
    }

    // 2) Sessão (memória de longo prazo)
    let { data: session } = await supabase
      .from("sdr_sessions")
      .select("*")
      .eq("agent_id", agent.id)
      .eq("owner_user_id", owner_user_id)
      .eq("waba_connection_id", waba_connection_id)
      .eq("phone", contact_phone)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (body.session_id && session?.id !== body.session_id) return json({ error: "Sessão inválida para o SDR selecionado" }, 403);

    if (session?.status === "follow_up") {
      const { error: resumeError } = await supabase.from("sdr_sessions").update({ status: "active" }).eq("id", session.id).eq("status", "follow_up");
      if (resumeError) throw resumeError;
      session.status = "active";
    }
    if (session && !canResumeSession(session, agent.objective, trigger_type)) {
      return json({ skipped: "sessão encerrada ou sob atendimento humano", sent: 0 });
    }

    if (session && session.status !== "active") {
      const { error } = await supabase.from("sdr_sessions")
        .update({ status: "active", closed_reason: null }).eq("id", session.id);
      if (error) throw error;
      session.status = "active";
    }

    if (!session) {
      const { data: created, error: sessionError } = await supabase
        .from("sdr_sessions")
        .insert({
          agent_id: agent.id,
          owner_user_id,
          phone: contact_phone,
          contact_name: contact_name || null,
          status: "active",
          conversation_id: convId,
          waba_connection_id,
          phone_number_id: phone_number_id || null,
          user_id: user_id || owner_user_id,
        })
        .select("*")
        .maybeSingle();
      if (sessionError || !created) throw new Error("Não foi possível iniciar a sessão do SDR");
      session = created;
    } else {
      const { data: updated } = await supabase
        .from("sdr_sessions")
        .update({
          conversation_id: convId || session.conversation_id,
          waba_connection_id,
          phone_number_id: phone_number_id || session.phone_number_id,
          user_id: user_id || owner_user_id,
          ...(["inbound", "flow"].includes(trigger_type) ? { next_followup_at: null, followup_reason: null } : {}),
        })
        .eq("id", session.id)
        .select("*")
        .maybeSingle();
      session = updated ?? session;
    }

    if (flowContext) {
      const memory = { ...(session.memory || {}), flow_context: flowContext };
      const { error: contextError } = await supabase.from("sdr_sessions").update({ memory }).eq("id", session.id);
      if (contextError) throw contextError;
      session.memory = memory;
    }

    if (!isWithinSchedule(agent.schedule)) {
      if (agent.schedule?.queue_outside_hours && session?.id && trigger_type === "inbound") {
        const resumeAt = nextScheduleOpening(agent.schedule);
        await supabase.from("sdr_sessions").update({
          next_followup_at: resumeAt,
          followup_reason: "outside_business_hours",
          last_reply_at: new Date().toISOString(),
        }).eq("id", session.id);
        console.log(`[sdr-dispatch] fora do horário — resposta agendada para ${resumeAt} (${contact_phone})`);
        return json({ queued: true, resume_at: resumeAt, sent: 0 });
      }
      console.log(`[sdr-dispatch] fora do horário configurado e sem fila — ${contact_phone}`);
      return json({ skipped: "fora do horário configurado", sent: 0 });
    }


    if (trigger_type === "inbound" && !flowSession && firstContactOnly(activation, session?.replies_received ?? 0)) {
      return json({ skipped: "gatilho configurado apenas para o primeiro contato" });
    }

    // 3) Histórico da conversa
    let history: { role: string; content: string }[] = [];
    if (convId) {
      const { data: msgs } = await supabase
        .from("chat_messages")
        .select("direction, content, created_at")
        .eq("conversation_id", convId)
        .order("created_at", { ascending: false })
        .limit(20);
      const decryptedMsgs = await Promise.all((msgs || []).map(decryptMessageFields));
      history = decryptedMsgs
        .reverse()
        .filter((m: any) => m.content)
        .map((m: any) => ({
          role: m.direction === "outbound" ? "assistant" : "user",
          content: m.content,
        }));
    }

    // 4) Contexto consolidado do lead no CRM e na análise comercial.
    // Use only real columns: the previous query requested name/stage/notes/score,
    // which do not exist in leads and silently discarded all researched context.
    let leadContext: Record<string, unknown> = {
      phone: contact_phone,
      contact_name: contact_name || null,
      whatsapp_profile_name: contact_name || null,
      flow_context: flowContext || session.memory?.flow_context || null,
    };
    try {
      const { data: lead } = await supabase
        .from("leads")
        .select("id, contact_name, company_name, email, category, city, region, website, origin, ai_score, opportunity_level, closing_probability, ai_diagnosis, ai_recommended_action, enrichment_data, whatsapp_status, pipeline_stage_id, responsible_user_id")
        .or(`owner_user_id.eq.${owner_user_id},user_id.eq.${owner_user_id}`)
        .ilike("phone", `%${tail}`)
        .limit(1)
        .maybeSingle();
      if (lead) {
        leadContext = { ...leadContext, ...lead };
        if (session && !session.lead_id) {
          await supabase.from("sdr_sessions").update({ lead_id: lead.id }).eq("id", session.id);
        }
      }
      const { data: revenueLead } = await supabase
        .from("revenue_leads")
        .select("name, status_bucket, score_total, score_intent, score_engagement, score_urgency, score_risk, last_intent_category, last_intent_subtype, risk_state, risk_reason, tags, notes, estimated_ticket_value, responsible_user_id")
        .eq("owner_user_id", owner_user_id)
        .or(`phone_e164.ilike.%${tail}`)
        .limit(1)
        .maybeSingle();
      if (revenueLead) leadContext = { ...leadContext, revenue_analysis: revenueLead };
    } catch (contextError) {
      console.error("[sdr-dispatch] falha ao carregar contexto comercial:", contextError);
    }

    // 5) Cérebro (9 camadas)
    const brainRes = await fetch(`${SUPABASE_URL}/functions/v1/sdr-brain`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
      body: JSON.stringify({
        agentId: agent.id,
        message: inboundMessage || "",
        triggerType: trigger_type === "flow" ? "inbound" : trigger_type,
        history,
        leadContext,
        sessionId: session?.id ?? null,
      }),
    });

    if (!brainRes.ok) {
      const err = await brainRes.text();
      console.error("[sdr-dispatch] sdr-brain falhou:", brainRes.status, err);
      return json({ error: "brain_failed", status: brainRes.status, details: err }, 502);
    }

    const brain = await brainRes.json();
    const messages: string[] = Array.isArray(brain.messages) ? brain.messages : [];
    const nextAction: string = brain.next_action || "aguardar";

    if (nextAction === "aguardar" || messages.length === 0) {
      return json({ ok: true, sent: 0, next_action: nextAction });
    }

    if (nextAction === "encerrar" || nextAction === "chamar_vendedor") {
      await supabase
        .from("sdr_sessions")
        .update({ status: nextAction === "encerrar" ? "closed" : "handoff" })
        .eq("id", session?.id)
        .in("status", ["active", "follow_up", "won", nextAction === "encerrar" ? "closed" : "handoff"]);

      // Vendedores a avisar: handoff usa strategy.handoff_sellers, encerramento usa closing.notify_sellers
      const sellers: any[] =
        agent.closing?.notify_seller === false
          ? []
          : nextAction === "chamar_vendedor"
          ? (agent.strategy?.handoff_sellers ?? [])
          : (agent.closing?.notify_sellers ?? []);

      const firstSellerId = sellers.find((s: any) => s?.user_id)?.user_id ?? null;
      if (nextAction === "chamar_vendedor" && firstSellerId && convId) {
        await supabase
          .from("chat_conversations")
          .update({ responsible_user_id: firstSellerId })
          .eq("id", convId);
      }

      const wabaLabel = (() => {
        return phone_number_id || "";
      })();

      for (const seller of sellers) {
        if (!seller?.email) continue;
        try {
          await fetch(`${SUPABASE_URL}/functions/v1/send-email`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${SERVICE_KEY}` },
            body: JSON.stringify({
              user_id: owner_user_id,
              email_type: "SDR_SELLER_HANDOFF",
              override_email: seller.email,
              idempotency_key: `sdr-handoff-${session?.id ?? contact_phone}-${nextAction}-${seller.email}`,
              payload: {
                sdr_name: agent.name,
                contact_name: contact_name || contact_phone,
                contact_phone,
                waba_number: wabaLabel,
                reason:
                  nextAction === "chamar_vendedor"
                    ? "O agente identificou que este contato precisa de atendimento humano agora."
                    : "O SDR concluiu o ciclo de follow-ups e encerrou a conversa.",
                summary: brain.strategy?.estrategia || brain.analysis?.estrategia || "",
                next_step:
                  nextAction === "chamar_vendedor"
                    ? "Assuma a conversa no chat: você já é o responsável por este lead."
                    : "Avalie se vale uma nova tentativa manual com este lead.",
              },
            }),
          });
        } catch (err) {
          console.error("[sdr-dispatch] falha ao avisar vendedor", seller.email, err);
        }
      }
    }

    // 6) Envio pelo WhatsApp (Meta Cloud API)
    const isEvolution = connection?.provider === "evolution";
    if (!connection || (!isEvolution && !connection.access_token)) {
      return json({ error: "Conexão WhatsApp não encontrada" }, 404);
    }
    const pnid = phone_number_id || connection.phone_number_id;
    const EVO_URL = (Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "");
    const EVO_KEY = Deno.env.get("EVOLUTION_API_KEY") || "";

    // Envia uma mensagem de texto pelo provedor correto (Meta Cloud ou Evolution)
    const sendText = async (body: string): Promise<{ ok: boolean; id: string | null; raw: any }> => {
      if (isEvolution) {
        const r = await fetch(`${EVO_URL}/message/sendText/${connection.evolution_instance_name}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: EVO_KEY },
          body: JSON.stringify({ number: String(contact_phone).replace(/\D/g, ""), text: body }),
        });
        const j = await r.json().catch(() => ({}));
        return { ok: r.ok && !!j?.key?.id, id: j?.key?.id || null, raw: j };
      }
      const r = await fetch(`https://graph.facebook.com/${META_API_VERSION}/${pnid}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${connection.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: String(contact_phone).replace(/\D/g, ""),
          type: "text",
          text: { body },
        }),
      });
      const j = await r.json().catch(() => ({}));
      return { ok: r.ok, id: j?.messages?.[0]?.id || null, raw: j };
    };

    let sent = 0;
    const initialDelay = responseDelayMs(agent, inboundMessage || "", messages.join(" "), trigger_type);
    if (initialDelay > 0) await new Promise((resolve) => setTimeout(resolve, initialDelay));
    if (!isWithinSchedule(agent.schedule)) {
      return json({ skipped: "horário de atendimento encerrado durante o processamento", sent: 0 });
    }
    for (const text of messages) {
      // pausa curta entre mensagens para soar humano
      if (sent > 0) await new Promise((r) => setTimeout(r, 1800));

      // Revalidar após a espera: uma pausa humana pode ter ocorrido enquanto a IA escrevia.
      const { data: currentSession, error: currentError } = await supabase
        .from("sdr_sessions").select("status").eq("id", session.id).maybeSingle();
      if (currentError || !currentSession ||
          !["active", "follow_up", "won", ...(nextAction === "chamar_vendedor" ? ["handoff"] : []), ...(nextAction === "encerrar" ? ["closed"] : [])].includes(currentSession.status)) {
        return json({ skipped: "SDR interrompido durante o processamento", sent });
      }
      const sendResult = await sendText(text);
      const metaJson = sendResult.raw;
      if (!sendResult.ok) {
        console.error("[sdr-dispatch] envio falhou:", isEvolution ? "evolution" : "meta", JSON.stringify(metaJson));
        if (convId) {
          await supabase.from("chat_messages").insert(await encryptMessageFields({
            conversation_id: convId,
            user_id: user_id || owner_user_id,
            owner_user_id,
            direction: "outbound",
            message_type: "text",
            content: text,
            status: "failed",
          }));
        }
        break;
      }
      sent++;

      if (convId) {
        await supabase.from("chat_messages").insert(await encryptMessageFields({
          conversation_id: convId,
          user_id: user_id || owner_user_id,
          owner_user_id,
          waba_message_id: sendResult.id || null,
          direction: "outbound",
          message_type: "text",
          content: text,
          status: "sent",
        }));
      }
    }

    if (convId && sent > 0) {
      await supabase
        .from("chat_conversations")
        .update(await encryptConversationPreview({
          last_message_text: messages[sent - 1],
          last_message_at: new Date().toISOString(),
          last_message_type: "text",
          last_message_direction: "outbound",
        }))
        .eq("id", convId);
    }

    if (session?.id) {
      await supabase.from("sdr_sessions").update({
        last_processed_at: new Date().toISOString(),
        ...(trigger_type === "followup" ? { followups_sent: (session.followups_sent ?? 0) + 1 } : {}),
      }).eq("id", session.id);
    }

    console.log(`[sdr-dispatch] SDR ${agent.name} respondeu ${sent} mensagem(ns) para ${contact_phone}`);
    return json({ ok: true, agent_id: agent.id, sent, next_action: nextAction });
  } catch (e) {
    console.error("[sdr-dispatch]", e);
    return json({ error: e instanceof Error ? e.message : "Erro" }, 500);
  }
}

if (import.meta.main) Deno.serve(handleDispatch);
