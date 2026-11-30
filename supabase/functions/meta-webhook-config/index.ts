import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { z } from "npm:zod@3.25.76";

const META_API_VERSION = Deno.env.get("META_API_VERSION") ?? "v25.0";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const VERIFY_TOKEN = Deno.env.get("META_WEBHOOK_VERIFY_TOKEN") ?? "wiize-meta-webhook-2026";
const GRAPH_VERSION = META_API_VERSION;
const META_APP_ID = Deno.env.get("META_APP_ID") ?? "988774494328539";

// Callback do próprio backend atual. Pode ser sobrescrito via env META_WEBHOOK_CALLBACK_URL.
const CALLBACK_URL =
  Deno.env.get("META_WEBHOOK_CALLBACK_URL") ??
  `${SUPABASE_URL}/functions/v1/meta-webhook`;

// Lista canônica de eventos obrigatórios para o sistema funcionar (chat, campanhas, métricas).
const REQUIRED_EVENTS = [
  "messages",
  "message_template_status_update",
  "message_template_quality_update",
  "account_update",
  "account_review_update",
  "phone_number_quality_update",
  "phone_number_name_update",
  "business_capability_update",
  "security",
];

type StepStatus = "ok" | "warning" | "error" | "skipped";
type DiagnosticStep = {
  key: string;
  label: string;
  status: StepStatus;
  summary: string;
  details?: string[];
  technical?: string;
  fbtrace_id?: string;
};

type GraphError = {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  fbtrace_id?: string;
};

type GraphResult = {
  ok: boolean;
  status: number;
  data: any;
  error: GraphError | null;
  raw: string;
};

function redact(value: string, token?: string | null) {
  let out = value;
  if (token) out = out.split(token).join("***TOKEN***");
  return out.replace(/access_token=([^&\s"]+)/g, "access_token=***TOKEN***");
}

async function graphRequest(
  path: string,
  token: string,
  opts: { method?: "GET" | "POST"; params?: Record<string, string>; body?: Record<string, unknown> } = {}
): Promise<GraphResult> {
  const method = opts.method ?? "GET";
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(opts.params ?? {})) url.searchParams.set(k, v);
  const init: RequestInit = { method };

  if (method === "GET") {
    url.searchParams.set("access_token", token);
  } else {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify({ access_token: token, ...(opts.body ?? {}) });
  }

  try {
    const response = await fetch(url.toString(), init);
    const text = redact(await response.text(), token).slice(0, 1200);
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    const error = (data?.error ?? (!response.ok ? { message: text } : null)) as GraphError | null;
    return { ok: response.ok && !error, status: response.status, data, error, raw: text };
  } catch (e) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: { message: (e as Error).message, type: "FetchError" },
      raw: (e as Error).message,
    };
  }
}

async function ensureAppWebhookSubscription(): Promise<GraphResult> {
  const appSecret = Deno.env.get("META_APP_SECRET") ?? "";
  if (!META_APP_ID || !appSecret) {
    return { ok: false, status: 0, data: null, error: { message: "META_APP_ID ou META_APP_SECRET ausente" }, raw: "missing app credentials" };
  }
  const appToken = `${META_APP_ID}|${appSecret}`;
  const params = new URLSearchParams({
    object: "whatsapp_business_account",
    callback_url: CALLBACK_URL,
    verify_token: VERIFY_TOKEN,
    fields: REQUIRED_EVENTS.join(","),
    access_token: appToken,
  });

  try {
    const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${META_APP_ID}/subscriptions`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const raw = redact(await response.text(), appToken).slice(0, 1200);
    let data: any = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = { raw }; }
    const error = (data?.error ?? (!response.ok ? { message: raw } : null)) as GraphError | null;
    return { ok: response.ok && !error, status: response.status, data, error, raw };
  } catch (e) {
    return { ok: false, status: 0, data: null, error: { message: (e as Error).message, type: "FetchError" }, raw: (e as Error).message };
  }
}

function explainGraphError(error: GraphError | null, status: number, context: "token" | "waba" | "phone" | "subscribe" | "events", ids: { wabaId?: string | null; phoneNumberId?: string | null }) {
  const msg = error?.message ?? "Erro desconhecido da Graph API";
  const lower = msg.toLowerCase();
  const code = error?.code;

  if (code === 190) {
    return {
      title: "Access token inválido ou expirado",
      cause: "A Graph rejeitou o token antes de validar a WABA.",
      action: "Gere um novo token do System User com business_management, whatsapp_business_management e whatsapp_business_messaging, depois reconecte o número na Wiize.",
    };
  }

  if (status === 403 || code === 200 || lower.includes("permission")) {
    return {
      title: "Permissão insuficiente no token ou no App",
      cause: "O token existe, mas não tem acesso de gerenciamento à WABA/App para instalar webhook.",
      action: "No Business Manager, dê Controle total ao System User no App e na Conta do WhatsApp, gere outro token marcando whatsapp_business_management e conecte novamente.",
    };
  }

  if (code === 100 && lower.includes("subscribed_apps")) {
    const sameId = ids.wabaId && ids.phoneNumberId && ids.wabaId === ids.phoneNumberId;
    return {
      title: sameId ? "WABA ID está igual ao Phone Number ID" : "ID usado não aceita subscribed_apps",
      cause: "O endpoint /subscribed_apps só funciona no ID da Conta do WhatsApp Business (WABA). Esse erro aparece quando foi salvo Phone Number ID, App ID, Business ID ou um objeto sem esse campo.",
      action: "Reconecte usando o ID da Conta do WhatsApp Business. Não use o ID do número aprovado. Se o ID estiver correto, vincule o App à WABA em Contas do WhatsApp → Apps e gere novo token.",
    };
  }

  if (code === 100 || lower.includes("unsupported get request") || lower.includes("object does not exist")) {
    return {
      title: context === "waba" ? "WABA ID inválido ou sem acesso" : "ID inválido ou sem acesso",
      cause: "A Graph não conseguiu abrir esse objeto com o token atual.",
      action: "Confira se o ID salvo como WABA ID é a Conta do WhatsApp Business e se o System User tem Controle total nela.",
    };
  }

  if (context === "events") {
    return {
      title: "Não foi possível listar os eventos inscritos",
      cause: "A assinatura pode existir, mas a Graph não retornou a lista de subscribed_fields.",
      action: "Confira manualmente no App da Meta se todos os Webhook fields estão marcados. O teste ainda tenta instalar a assinatura via POST.",
    };
  }

  return {
    title: "Erro inesperado da Graph API",
    cause: msg,
    action: "Refaça o token e valide se o App, WABA e número pertencem ao mesmo Business Manager.",
  };
}

function graphTechnical(r: GraphResult, token?: string | null) {
  const e = r.error;
  const err = e ? ` ${JSON.stringify(e)}` : ` ${r.raw}`;
  return redact(`graph status=${r.status}${err}`, token).slice(0, 500);
}

function parseSubscribedFields(apps: any[]) {
  const fields = new Set<string>();
  for (const app of apps) {
    const arr: any[] = Array.isArray(app?.subscribed_fields) ? app.subscribed_fields : [];
    for (const f of arr) {
      const name = typeof f === "string" ? f : f?.name;
      if (name) fields.add(String(name));
    }
  }
  return Array.from(fields);
}

function parseSubscribedAppLabels(apps: any[]) {
  return apps
    .map((app) => {
      const data = app?.whatsapp_business_api_data ?? app;
      const label = data?.name || data?.id || app?.id;
      return label ? String(label) : null;
    })
    .filter(Boolean) as string[];
}

const ManualConnectSchema = z.object({
  action: z.literal("connect_manual"),
  access_token: z.string().trim().min(10).max(10000),
  waba_id: z.string().trim().regex(/^\d{5,30}$/),
  phone_number_id: z.string().trim().regex(/^\d{5,30}$/),
  nickname: z.string().trim().max(80).optional().nullable(),
  responsible_user_id: z.string().uuid().optional().nullable(),
});

function manualGraphMessage(result: GraphResult, context: "phone" | "waba" | "phones") {
  const code = result.error?.code;
  if (result.status === 0) {
    return "Não foi possível falar com a Meta agora. Aguarde alguns instantes e tente novamente; seus dados continuam preenchidos.";
  }
  if (code === 190) {
    return "O Access Token foi recusado ou expirou. Gere um novo token permanente do System User com acesso ao WhatsApp e tente novamente.";
  }
  if (context === "phone" && (code === 100 || result.status === 404)) {
    return "A Meta não encontrou esse Phone Number ID. Confirme se o número está ativo na Meta e copie novamente o Phone Number ID exibido no painel da conta do cliente.";
  }
  if ((context === "waba" || context === "phones") && (code === 100 || result.status === 404)) {
    return "A Meta não encontrou essa conta WhatsApp Business (WABA) com o token informado. Confira o WABA ID e o acesso do System User à conta.";
  }
  if (result.status === 403 || code === 200) {
    return "O token não tem permissão para acessar esse número. Dê Controle total ao System User na conta WhatsApp Business e gere um novo token com as permissões de gerenciamento e mensagens.";
  }
  return result.error?.message
    ? `A Meta recusou os dados informados: ${result.error.message}`
    : "A Meta não conseguiu validar os dados agora. Tente novamente em alguns instantes.";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return json({ error: "unauthorized" }, 401);
    }

    const jwt = authHeader.replace("Bearer ", "").trim();
    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: authHeader } },
    });

    // Resolve o usuário de forma resiliente: getClaims (JWKS) pode falhar
    // dependendo do algoritmo de assinatura do projeto — nesse caso caímos
    // para getUser, que sempre valida no Auth server.
    let userId: string | null = null;
    try {
      const { data: claims } = await userClient.auth.getClaims(jwt);
      userId = (claims?.claims?.sub as string | undefined) ?? null;
    } catch (_) {
      userId = null;
    }
    if (!userId) {
      const { data: userData } = await userClient.auth.getUser(jwt);
      userId = userData?.user?.id ?? null;
    }
    if (!userId) return json({ error: "unauthorized" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    // Sub-usuários (account_members) enxergam as conexões do dono da conta.
    const { data: member } = await admin
      .from("account_members")
      .select("owner_user_id")
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle();
    const ownerId = (member?.owner_user_id as string | undefined) ?? userId;

    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const action = body.action ?? "info";

    // -------- Conexão manual validada no servidor --------
    // O navegador não chama mais a Graph API diretamente: além de evitar erros
    // genéricos de CORS/rede, isto permite explicar a recusa real da Meta.
    if (action === "connect_manual") {
      const parsed = ManualConnectSchema.safeParse(body);
      if (!parsed.success) {
        return json({ success: false, message: "Confira o token, o WABA ID e o Phone Number ID. Os dois IDs devem conter apenas números." }, 400);
      }
      const input = parsed.data;

      const phone = await graphRequest(input.phone_number_id, input.access_token, {
        params: { fields: "id,display_phone_number,verified_name" },
      });
      if (!phone.ok) {
        return json({ success: false, message: manualGraphMessage(phone, "phone"), code: phone.error?.code ?? null });
      }

      const waba = await graphRequest(input.waba_id, input.access_token, {
        params: { fields: "id,name" },
      });
      if (!waba.ok) {
        return json({ success: false, message: manualGraphMessage(waba, "waba"), code: waba.error?.code ?? null });
      }

      const phoneNumbers = await graphRequest(`${input.waba_id}/phone_numbers`, input.access_token, {
        params: { fields: "id,display_phone_number", limit: "100" },
      });
      if (!phoneNumbers.ok) {
        return json({ success: false, message: manualGraphMessage(phoneNumbers, "phones"), code: phoneNumbers.error?.code ?? null });
      }
      const phones: any[] = Array.isArray(phoneNumbers.data?.data) ? phoneNumbers.data.data : [];
      if (!phones.some((item) => String(item.id) === input.phone_number_id)) {
        return json({
          success: false,
          message: "Esse Phone Number ID não pertence à WABA informada. Copie novamente os dois IDs da mesma conta em Contas do WhatsApp → seu número.",
        });
      }

      if (input.responsible_user_id && input.responsible_user_id !== ownerId) {
        const { data: responsibleMembership } = await admin
          .from("account_members")
          .select("user_id")
          .eq("owner_user_id", ownerId)
          .eq("user_id", input.responsible_user_id)
          .eq("status", "active")
          .maybeSingle();
        if (!responsibleMembership) {
          return json({ success: false, message: "O responsável selecionado não pertence à sua conta. Atualize a página e selecione novamente." }, 403);
        }
      }

      const { data: phoneExisting, error: phoneExistingError } = await admin
        .from("user_waba_connections")
        .select("id, user_id, owner_user_id")
        .eq("phone_number_id", input.phone_number_id)
        .maybeSingle();
      if (phoneExistingError) return json({ success: false, message: "Não foi possível conferir a conexão existente. Tente novamente." }, 500);

      const phoneOwner = phoneExisting?.owner_user_id ?? phoneExisting?.user_id;
      if (phoneExisting && phoneOwner !== ownerId) {
        return json({
          success: false,
          message: "Este número já está conectado em outra conta Wiize. Desconecte-o na outra conta antes de vinculá-lo aqui.",
        });
      }

      // Remover e recadastrar um número na Meta pode mudar somente o Phone Number ID.
      // A restrição UNIQUE(user_id, waba_id) exige atualizar a conexão antiga,
      // em vez de inserir uma segunda linha para a mesma WABA.
      const { data: wabaExisting, error: wabaExistingError } = await admin
        .from("user_waba_connections")
        .select("id, user_id, owner_user_id")
        .eq("user_id", ownerId)
        .eq("waba_id", input.waba_id)
        .eq("provider", "meta")
        .maybeSingle();
      if (wabaExistingError) return json({ success: false, message: "Não foi possível localizar a conexão anterior desta WABA. Tente novamente." }, 500);
      if (phoneExisting && wabaExisting && phoneExisting.id !== wabaExisting.id) {
        return json({ success: false, message: "Há duas conexões antigas para estes dados. Para preservar o histórico, fale com o suporte antes de unir os cadastros." });
      }
      const existing = phoneExisting ?? wabaExisting;

      const payload = {
        user_id: ownerId,
        owner_user_id: ownerId,
        provider: "meta",
        waba_id: input.waba_id,
        phone_number_id: input.phone_number_id,
        access_token: input.access_token,
        display_phone_number: phone.data?.display_phone_number ?? null,
        business_name: waba.data?.name ?? null,
        nickname: input.nickname || null,
        responsible_user_id: input.responsible_user_id ?? null,
        status: "active",
        raw_signup_data: { source: "manual_server", connected_at: new Date().toISOString() },
      };
      const selectedFields = "id, waba_id, phone_number_id, display_phone_number, business_name, status, nickname";
      const operation = existing?.id
        ? await admin.from("user_waba_connections").update(payload).eq("id", existing.id).select(selectedFields).single()
        : await admin.from("user_waba_connections").insert(payload).select(selectedFields).single();

      if (operation.error || !operation.data) {
        console.error("[meta-webhook-config] manual connection save error", operation.error);
        const duplicate = operation.error?.message?.includes("duplicate key");
        return json({
          success: false,
          message: duplicate
            ? "Este número ou esta WABA já está conectado. Atualize a lista de números e tente novamente."
            : "A Meta validou os dados, mas não foi possível salvar a conexão. Tente novamente; nenhuma cobrança ou mensagem foi feita.",
        });
      }

      let subscribe = await graphRequest(`${input.waba_id}/subscribed_apps`, input.access_token, {
        method: "POST",
        body: { subscribed_fields: REQUIRED_EVENTS },
      });
      if (!subscribe.ok) {
        const fallback = await graphRequest(`${input.waba_id}/subscribed_apps`, input.access_token, { method: "POST" });
        if (fallback.ok) subscribe = fallback;
      }
      const webhookVerifiedAt = subscribe.ok ? new Date().toISOString() : null;
      await admin.from("user_waba_connections").update({ webhook_verified_at: webhookVerifiedAt }).eq("id", operation.data.id);

      return json({
        success: true,
        connection: operation.data,
        warning: subscribe.ok
          ? null
          : "O número foi salvo, mas a Meta não confirmou o webhook. Abra Meta → Configurações → Webhook e use Revalidar.",
      });
    }

    // -------- VALIDATE handshake against the live webhook --------
    if (action === "validate") {
      const connectionId: string | undefined = body.connection_id;
      if (!connectionId) return json({ error: "connection_id required" }, 400);

      // Ensure connection belongs to user
      const { data: conn, error: connErr } = await admin
        .from("user_waba_connections")
        .select("id, user_id, owner_user_id, waba_id, phone_number_id, display_phone_number, business_name, status, access_token")
        .eq("id", connectionId)
        .maybeSingle();
      const connOwner = (conn?.owner_user_id as string | undefined) ?? (conn?.user_id as string | undefined);
      if (connErr || !conn || connOwner !== ownerId) {
        return json({ error: "connection not found" }, 404);
      }


      const diagnostics: DiagnosticStep[] = [];
      let mainIssue: ReturnType<typeof explainGraphError> | null = null;
      const ids = { wabaId: conn.waba_id, phoneNumberId: conn.phone_number_id };

      const pushStep = (step: DiagnosticStep) => diagnostics.push(step);
      const setIssueFrom = (r: GraphResult, context: "token" | "waba" | "phone" | "subscribe" | "events") => {
        if (!mainIssue) mainIssue = explainGraphError(r.error, r.status, context, ids);
      };

      pushStep({
        key: "saved_ids",
        label: "IDs salvos na Wiize",
        status: !conn.access_token || !conn.waba_id ? "error" : conn.phone_number_id && conn.phone_number_id === conn.waba_id ? "warning" : "ok",
        summary: !conn.access_token
          ? "Esta conexão não tem access token salvo."
          : !conn.waba_id
            ? "Esta conexão não tem WABA ID salvo."
            : conn.phone_number_id && conn.phone_number_id === conn.waba_id
              ? "O WABA ID salvo está igual ao Phone Number ID; isso geralmente está errado."
              : "WABA ID, Phone Number ID e token existem na conexão.",
        details: [
          `WABA ID salvo: ${conn.waba_id || "—"}`,
          `Phone Number ID salvo: ${conn.phone_number_id || "—"}`,
          `Número: ${conn.display_phone_number || "—"}`,
        ],
      });

      // ---------- 1) Handshake real contra o webhook ----------
      const challenge = `lov-${crypto.randomUUID().slice(0, 12)}`;
      const handshakeUrl = `${CALLBACK_URL}?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(
        VERIFY_TOKEN
      )}&hub.challenge=${challenge}`;

      let handshakeOk = false;
      let handshakeDetail = "";
      try {
        const r = await fetch(handshakeUrl, { method: "GET" });
        const text = await r.text();
        handshakeOk = r.status === 200 && text.trim() === challenge;
        handshakeDetail = handshakeOk ? "ok" : `status=${r.status} body=${text.slice(0, 80)}`;
      } catch (e) {
        handshakeDetail = `fetch error: ${(e as Error).message}`;
      }

      pushStep({
        key: "callback_handshake",
        label: "Callback URL e Verify Token",
        status: handshakeOk ? "ok" : "error",
        summary: handshakeOk ? "A URL respondeu o challenge corretamente." : "A Callback URL não respondeu o challenge esperado.",
        technical: handshakeDetail,
      });

      // ---------- 2) Diagnóstico completo contra a Graph API ----------
      let subscribedEvents: string[] = [];
      let missingEvents: string[] = [];
      let eventsDetail = "";
      let eventsOk = false;
      let tokenOk = false;
      let wabaOk = false;
      let phoneInWabaOk = true;
      let subscriptionOk = false;

      if (!conn.access_token) {
        eventsDetail = "Sem access_token salvo para esta conexão. Reconecte o número.";
        mainIssue = {
          title: "Access token ausente",
          cause: "A conexão foi salva sem token de acesso para chamar a Graph API.",
          action: "Reconecte o número e gere um novo token do System User.",
        };
      } else {
        const me = await graphRequest("me", conn.access_token, { params: { fields: "id,name" } });
        tokenOk = me.ok;
        pushStep({
          key: "token",
          label: "Access token",
          status: me.ok ? "ok" : "error",
          summary: me.ok ? "Token aceito pela Graph API." : "Token recusado pela Graph API.",
          details: me.ok ? [`Token pertence ao objeto: ${me.data?.name || me.data?.id || "identificado"}`] : undefined,
          technical: me.ok ? undefined : graphTechnical(me, conn.access_token),
          fbtrace_id: me.error?.fbtrace_id,
        });
        if (!me.ok) setIssueFrom(me, "token");

        const waba = await graphRequest(conn.waba_id, conn.access_token, {
          params: { fields: "id,name,currency,timezone_id,account_review_status,business_verification_status" },
        });
        wabaOk = waba.ok;
        pushStep({
          key: "waba_object",
          label: "WABA ID",
          status: waba.ok ? "ok" : "error",
          summary: waba.ok ? "A Graph abriu o objeto salvo como WABA ID." : "A Graph não conseguiu abrir o WABA ID salvo.",
          details: waba.ok ? [`Nome/ID retornado: ${waba.data?.name || waba.data?.id || conn.waba_id}`] : undefined,
          technical: waba.ok ? undefined : graphTechnical(waba, conn.access_token),
          fbtrace_id: waba.error?.fbtrace_id,
        });
        if (!waba.ok) setIssueFrom(waba, "waba");

        const phoneNumbers = await graphRequest(`${conn.waba_id}/phone_numbers`, conn.access_token, {
          params: { fields: "id,display_phone_number,verified_name,quality_rating,name_status,code_verification_status", limit: "50" },
        });
        const phones: any[] = Array.isArray(phoneNumbers.data?.data) ? phoneNumbers.data.data : [];
        if (phoneNumbers.ok) {
          wabaOk = true;
          const savedPhoneFound = conn.phone_number_id ? phones.some((p) => String(p.id) === String(conn.phone_number_id)) : true;
          const displayPhoneFound = conn.display_phone_number ? phones.some((p) => String(p.display_phone_number || "").replace(/\D/g, "") === String(conn.display_phone_number || "").replace(/\D/g, "")) : true;
          phoneInWabaOk = savedPhoneFound || displayPhoneFound;
          pushStep({
            key: "waba_phone_numbers",
            label: "Número dentro da WABA",
            status: phoneInWabaOk ? "ok" : "error",
            summary: phoneInWabaOk
              ? `A WABA retornou ${phones.length} número(s) e o número salvo pertence a ela.`
              : "A WABA abriu, mas o Phone Number ID salvo não aparece dentro dela.",
            details: phones.slice(0, 5).map((p) => `${p.display_phone_number || p.verified_name || "Número"} — ID ${p.id}`),
          });
          if (!phoneInWabaOk) {
            mainIssue = mainIssue ?? {
              title: "WABA ID e Phone Number ID não combinam",
              cause: "O número salvo na conexão não pertence à WABA usada no teste.",
              action: "Reconecte selecionando a WABA correta para esse número ou remova a conexão antiga e conecte de novo.",
            };
          }
        } else {
          pushStep({
            key: "waba_phone_numbers",
            label: "Número dentro da WABA",
            status: "error",
            summary: "Não foi possível listar os números dessa WABA.",
            technical: graphTechnical(phoneNumbers, conn.access_token),
            fbtrace_id: phoneNumbers.error?.fbtrace_id,
          });
          setIssueFrom(phoneNumbers, "waba");
        }

        if (conn.phone_number_id) {
          const phone = await graphRequest(conn.phone_number_id, conn.access_token, {
            params: { fields: "id,display_phone_number,verified_name,quality_rating,name_status,code_verification_status" },
          });
          pushStep({
            key: "phone_object",
            label: "Phone Number ID",
            status: phone.ok ? "ok" : "warning",
            summary: phone.ok ? "O Phone Number ID também é acessível com o token." : "Não consegui abrir o Phone Number ID diretamente.",
            details: phone.ok ? [`Número retornado: ${phone.data?.display_phone_number || phone.data?.verified_name || conn.phone_number_id}`] : undefined,
            technical: phone.ok ? undefined : graphTechnical(phone, conn.access_token),
            fbtrace_id: phone.error?.fbtrace_id,
          });
        }

        if (wabaOk) {
          const appSubscription = await ensureAppWebhookSubscription();
          pushStep({
            key: "app_subscription",
            label: "Callback do App Meta",
            status: appSubscription.ok ? "ok" : "warning",
            summary: appSubscription.ok
              ? "Callback do App configurado para receber eventos do WhatsApp."
              : "Não consegui atualizar automaticamente o callback do App, mas a assinatura da WABA ainda será testada.",
            technical: appSubscription.ok ? undefined : graphTechnical(appSubscription),
            fbtrace_id: appSubscription.error?.fbtrace_id,
          });

          let subscribe = await graphRequest(`${conn.waba_id}/subscribed_apps`, conn.access_token, {
            method: "POST",
            body: { subscribed_fields: REQUIRED_EVENTS },
          });

          if (!subscribe.ok) {
            const fallback = await graphRequest(`${conn.waba_id}/subscribed_apps`, conn.access_token, { method: "POST" });
            if (fallback.ok) subscribe = fallback;
          }

          subscriptionOk = subscribe.ok;
          pushStep({
            key: "subscribe_post",
            label: "Instalação do webhook na WABA",
            status: subscribe.ok ? "ok" : "error",
            summary: subscribe.ok ? "A Graph aceitou o POST em /{WABA_ID}/subscribed_apps." : "A Graph recusou a instalação do webhook na WABA.",
            technical: subscribe.ok ? undefined : graphTechnical(subscribe, conn.access_token),
            fbtrace_id: subscribe.error?.fbtrace_id,
          });
          if (!subscribe.ok) setIssueFrom(subscribe, "subscribe");

          const list = await graphRequest(`${conn.waba_id}/subscribed_apps`, conn.access_token);
          if (list.ok) {
            const apps: any[] = Array.isArray(list.data?.data) ? list.data.data : [];
            const fields = parseSubscribedFields(apps);
            if (fields.length > 0) {
              const present = new Set(fields);
              subscribedEvents = REQUIRED_EVENTS.filter((e) => present.has(e));
              missingEvents = REQUIRED_EVENTS.filter((e) => !present.has(e));
              eventsOk = missingEvents.length === 0;
              eventsDetail = eventsOk
                ? `Todos os ${REQUIRED_EVENTS.length} eventos inscritos`
                : `Faltando ${missingEvents.length}/${REQUIRED_EVENTS.length}: ${missingEvents.join(", ")}`;
              pushStep({
                key: "subscribed_fields",
                label: "Eventos inscritos",
                status: eventsOk ? "ok" : "error",
                summary: eventsDetail,
                details: subscribedEvents.length ? [`Inscritos: ${subscribedEvents.join(", ")}`] : undefined,
              });
            } else {
              eventsOk = subscriptionOk;
              missingEvents = [];
              const appLabels = parseSubscribedAppLabels(apps);
              eventsDetail = subscriptionOk
                ? "A Meta confirmou a assinatura da WABA. O endpoint oficial não retorna quais Webhook fields foram marcados no painel."
                : "A Meta retornou apps inscritos, mas a instalação automática não foi confirmada.";
              pushStep({
                key: "subscribed_fields",
                label: "Apps inscritos na WABA",
                status: subscriptionOk ? "warning" : "skipped",
                summary: eventsDetail,
                details: [
                  appLabels.length ? `Apps encontrados: ${appLabels.slice(0, 3).join(", ")}` : "A Meta retornou a assinatura, mas sem nome do app.",
                  "Os prints mostram os campos marcados no App; isso é validado manualmente porque a Graph não expõe essa lista por WABA.",
                ],
              });
            }
          } else {
            eventsOk = subscriptionOk;
            missingEvents = [];
            eventsDetail = subscriptionOk
              ? "Webhook instalado, mas a Graph não permitiu listar subscribed_apps via GET."
              : graphTechnical(list, conn.access_token);
            pushStep({
              key: "subscribed_fields",
              label: "Eventos inscritos",
              status: subscriptionOk ? "warning" : "error",
              summary: eventsDetail,
              technical: graphTechnical(list, conn.access_token),
              fbtrace_id: list.error?.fbtrace_id,
            });
            if (!subscriptionOk) setIssueFrom(list, "events");
          }
        } else {
          pushStep({
            key: "subscribe_post",
            label: "Instalação do webhook na WABA",
            status: "skipped",
            summary: "Etapa pulada porque o WABA ID falhou antes.",
          });
        }
      }

      const ok = handshakeOk && wabaOk && phoneInWabaOk && subscriptionOk && eventsOk;
      const firstError = diagnostics.find((s) => s.status === "error");
      const detail = ok
        ? `Webhook validado: callback ok + WABA acessível + assinatura instalada${subscribedEvents.length ? ` + ${subscribedEvents.length}/${REQUIRED_EVENTS.length} eventos` : ""}`
        : mainIssue
          ? `${mainIssue.title}: ${mainIssue.cause}`
          : firstError
            ? `${firstError.label}: ${firstError.summary}`
            : eventsDetail || "Webhook não validado";

      // Mark successful end-to-end validation. A failed diagnostic must not erase
      // a previously proven webhook: Graph API reads and callback checks can fail
      // transiently while deliveries keep working normally.
      if (ok) {
        await admin
          .from("user_waba_connections")
          .update({ webhook_verified_at: new Date().toISOString(), status: "active" })
          .eq("id", connectionId);
      }

      return json({
        ok,
        detail,
        issue: mainIssue,
        diagnostics,
        connection: {
          waba_id: conn.waba_id,
          phone_number_id: conn.phone_number_id,
          display_phone_number: conn.display_phone_number,
          business_name: conn.business_name,
        },
        handshake: { ok: handshakeOk, detail: handshakeDetail },
        events: {
          required: REQUIRED_EVENTS,
          subscribed: subscribedEvents,
          missing: missingEvents,
          ok: eventsOk,
        },
      });
    }

    // -------- DEFAULT: validate/repair the live WABA subscription before returning --------
    // webhook_verified_at is historical evidence, not current state. A WABA may be
    // unsubscribed later while the timestamp remains populated, producing a false
    // "configured" status until the user manually clicks Revalidate.
    const { data: rawConnections, error: connsErr } = await admin
      .from("user_waba_connections")
      .select("id, waba_id, phone_number_id, display_phone_number, business_name, status, webhook_verified_at, access_token")
      .or(`owner_user_id.eq.${ownerId},user_id.eq.${ownerId}`)
      .eq("status", "active")
      .eq("provider", "meta")
      .order("created_at", { ascending: true });
    if (connsErr) console.error("[meta-webhook-config] list error", connsErr);

    const connections = await Promise.all((rawConnections ?? []).map(async (conn: any) => {
      let liveVerified = false;
      if (conn.access_token && conn.waba_id) {
        // This is idempotent. It both checks and self-heals the same WABA
        // subscription that the manual Revalidate action installs.
        let subscribe = await graphRequest(`${conn.waba_id}/subscribed_apps`, conn.access_token, {
          method: "POST",
          body: { subscribed_fields: REQUIRED_EVENTS },
        });
        if (!subscribe.ok) {
          const fallback = await graphRequest(`${conn.waba_id}/subscribed_apps`, conn.access_token, { method: "POST" });
          if (fallback.ok) subscribe = fallback;
        }
        liveVerified = subscribe.ok;
      }

      if (liveVerified) {
        const verifiedAt = new Date().toISOString();
        await admin.from("user_waba_connections").update({ webhook_verified_at: verifiedAt }).eq("id", conn.id);
        return { ...conn, webhook_verified_at: verifiedAt, access_token: undefined };
      }

      // A definitive failed repair must not keep displaying an old green state.
      await admin.from("user_waba_connections").update({ webhook_verified_at: null }).eq("id", conn.id);
      return { ...conn, webhook_verified_at: null, access_token: undefined };
    }));

    return json({
      callback_url: CALLBACK_URL,
      verify_token: VERIFY_TOKEN,
      required_events: REQUIRED_EVENTS,
      connections: connections ?? [],
    });
  } catch (e) {
    console.error("[meta-webhook-config] error", e);
    return json({ error: (e as Error).message }, 500);
  }
});

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
