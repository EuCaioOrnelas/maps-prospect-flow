import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

const originalFetch = globalThis.fetch;
const envNames = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "WIIZE_MESSAGE_ENCRYPTION_KEY",
  "EVOLUTION_API_URL",
  "EVOLUTION_API_KEY",
] as const;
const savedEnv = Object.fromEntries(envNames.map((name) => [name, Deno.env.get(name)]));
Deno.env.set("SUPABASE_URL", "https://followup-runner-test.invalid");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "followup-runner-test-key");
Deno.env.set("WIIZE_MESSAGE_ENCRYPTION_KEY", "test-only-encryption-key-not-for-production-123456");
Deno.env.set("EVOLUTION_API_URL", "https://evolution-followup-test.invalid");
Deno.env.set("EVOLUTION_API_KEY", "test-provider-key");

const { handleScheduledTriggers } = await import("../functions/wa-flow-runner/index.ts");

const respond = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { "Content-Type": "application/json" },
});
const owner = "owner";
const phone = "5511999990000";
let triggerRef = "";
let conversation: any;
let flow: any;
let nodes: any[];
let edges: any[];
let execution: any;
let providerMode: "ok" | "fail" | "network" | "partial";
let providerCalls = 0;
let insertAttempts = 0;
let insertedIds: string[] = [];

function reset() {
  conversation = {
    id: "conversation",
    contact_phone: phone,
    contact_name: "Contato teste",
    last_message_at: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
    last_message_direction: "outbound",
  };
  triggerRef = `${conversation.id}:${conversation.last_message_at}`;
  flow = {
    id: "flow",
    owner_user_id: owner,
    user_id: owner,
    channel: "whatsapp",
    status: "active",
    api_type: "evolution",
    waba_connection_id: "connection",
    test_mode: false,
  };
  nodes = [
    { id: "entry", node_type: "entry", name: "Não respondeu", config: { trigger_type: "no_reply_hours", no_reply_hours: 24 } },
    { id: "message", node_type: "message", name: "Follow-up", config: { content: "Posso ajudar?" } },
    { id: "end", node_type: "end", name: "Fim", config: {} },
  ];
  edges = [
    { source_node_id: "entry", target_node_id: "message", source_handle: null },
    { source_node_id: "message", target_node_id: "end", source_handle: null },
  ];
  execution = null;
  providerMode = "ok";
  providerCalls = 0;
  insertAttempts = 0;
  insertedIds = [];

  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method || (input instanceof Request ? input.method : "GET");
    const body = init?.body ? JSON.parse(String(init.body)) : {};

    if (url.hostname === "evolution-followup-test.invalid" || url.hostname === "graph.facebook.com") {
      const call = ++providerCalls;
      if (providerMode === "network") throw new Error("conexão simulada indisponível");
      if (providerMode === "fail" || (providerMode === "partial" && call === 2)) {
        return respond({ error: "envio simulado recusado" }, 500);
      }
      return respond(url.hostname === "graph.facebook.com"
        ? { messages: [{ id: `outbound-${call}` }] }
        : { key: { id: `outbound-${call}` } });
    }

    if (url.pathname.endsWith("/wa_automation_flows")) return respond([flow]);
    if (url.pathname.endsWith("/wa_flow_nodes")) return respond(nodes);
    if (url.pathname.endsWith("/wa_flow_edges")) return respond(edges);

    if (url.pathname.endsWith("/chat_conversations")) {
      if (method === "PATCH") return respond(null);
      if (url.searchParams.get("select") === "id") return respond([{ id: conversation.id }]);
      const direction = url.searchParams.get("last_message_direction");
      const cutoff = url.searchParams.get("last_message_at")?.startsWith("lte.")
        ? url.searchParams.get("last_message_at")?.slice(4)
        : null;
      const eligible = (!direction || direction === `eq.${conversation.last_message_direction}`) &&
        (!cutoff || conversation.last_message_at <= cutoff);
      return respond(eligible ? [conversation] : []);
    }

    if (url.pathname.endsWith("/wa_flow_executions")) {
      if (method === "POST") {
        insertAttempts++;
        insertedIds.push(body.id);
        if (execution?.id === body.id) {
          return respond({ code: "23505", message: "duplicate execution id" }, 409);
        }
        execution = { ...body, id: body.id || "execution", node_history: [], collected_data: {} };
        return respond([execution]);
      }
      if (method === "PATCH") {
        if (!execution) return respond([]);
        if (body.status === "running" && execution.status !== "active") return respond([]);
        execution = { ...execution, ...body };
        return respond(url.searchParams.get("select") === "id" ? [{ id: execution.id }] : null);
      }
      if (method === "DELETE") {
        if (execution?.status === "failed" && execution?.last_error === "send_failed_before_delivery") execution = null;
        return respond(null);
      }
      if (url.searchParams.has("trigger_data->>trigger_ref")) {
        return respond(execution ? [{ trigger_data: execution.trigger_data }] : []);
      }
      return respond([]);
    }

    if (url.pathname.endsWith("/user_waba_connections")) {
      return respond([{
        id: "connection",
        owner_user_id: owner,
        user_id: owner,
        provider: flow.api_type === "evolution" ? "evolution" : "meta",
        evolution_instance_name: "instance",
        phone_number_id: "phone-number",
        access_token: flow.api_type === "evolution" ? null : "meta-test-token",
        status: "active",
      }]);
    }
    if (url.pathname.endsWith("/chat_messages")) return respond(null);
    if (url.pathname.endsWith("/leads")) return respond([]);

    throw new Error(`Consulta inesperada: ${method} ${url.pathname}${url.search}`);
  };
}

Deno.test("follow-up percorre entrada, mensagem Evolution e conclusão sem repetir no tick seguinte", async () => {
  reset();
  const first = await handleScheduledTriggers();
  assertEquals(first, 1);
  assertEquals(providerCalls, 1);
  assertEquals(execution.status, "completed");
  assertEquals(execution.trigger_data.trigger_ref, triggerRef);

  const second = await handleScheduledTriggers();
  assertEquals(second, 0);
  assertEquals(providerCalls, 1);
  assertEquals(insertAttempts, 1);
});

Deno.test("follow-up pela API Oficial da Meta também percorre o caminho completo", async () => {
  reset();
  flow.api_type = "meta";
  assertEquals(await handleScheduledTriggers(), 1);
  assertEquals(providerCalls, 1);
  assertEquals(execution.status, "completed");
});

Deno.test("resposta do contato ou abordagem recente impede o follow-up de 24 horas", async () => {
  reset();
  conversation.last_message_direction = "inbound";
  assertEquals(await handleScheduledTriggers(), 0);

  conversation.last_message_direction = "outbound";
  conversation.last_message_at = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  assertEquals(await handleScheduledTriggers(), 0);
  assertEquals(providerCalls, 0);
  assertEquals(execution, null);
});

Deno.test("falha antes de qualquer entrega não conta disparo e pode tentar de novo", async () => {
  reset();
  providerMode = "fail";
  assertEquals(await handleScheduledTriggers(), 0);
  assertEquals(execution, null);
  assertEquals(providerCalls, 1);

  providerMode = "ok";
  assertEquals(await handleScheduledTriggers(), 1);
  assertEquals(execution.status, "completed");
  assertEquals(providerCalls, 2);
  assertEquals(new Set(insertedIds).size, 1);
});

Deno.test("queda de rede não deixa execução travada nem bloqueia nova tentativa", async () => {
  reset();
  providerMode = "network";
  assertEquals(await handleScheduledTriggers(), 0);
  assertEquals(execution, null);

  providerMode = "ok";
  assertEquals(await handleScheduledTriggers(), 1);
  assertEquals(providerCalls, 2);
});

Deno.test("queda de rede da Meta também permite nova tentativa sem travar", async () => {
  reset();
  flow.api_type = "meta";
  providerMode = "network";
  assertEquals(await handleScheduledTriggers(), 0);
  assertEquals(execution, null);

  providerMode = "ok";
  assertEquals(await handleScheduledTriggers(), 1);
  assertEquals(providerCalls, 2);
});

Deno.test("falha parcial fica visível e não reenvia a primeira mensagem já entregue", async () => {
  reset();
  nodes[1].config = { items: [{ type: "text", content: "Primeira" }, { type: "text", content: "Segunda" }] };
  providerMode = "partial";
  assertEquals(await handleScheduledTriggers(), 0);
  assertEquals(providerCalls, 2);
  assertEquals(execution.status, "failed");
  assertEquals(execution.last_error, "send_failed_partial");

  assertEquals(await handleScheduledTriggers(), 0);
  assertEquals(providerCalls, 2);
});

Deno.test("ticks simultâneos não entregam o mesmo follow-up duas vezes", async () => {
  reset();
  const totals = await Promise.all([handleScheduledTriggers(), handleScheduledTriggers()]);
  assertEquals(totals.reduce((sum, value) => sum + value, 0), 1);
  assertEquals(providerCalls, 1);
  assert(execution);
});

Deno.test("restore follow-up runner test environment", () => {
  globalThis.fetch = originalFetch;
  for (const name of envNames) {
    const value = savedEnv[name];
    if (value) Deno.env.set(name, value); else Deno.env.delete(name);
  }
});
