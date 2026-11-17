import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleDispatch } from "../functions/sdr-dispatch/index.ts";

const originalFetch = globalThis.fetch;
const savedUrl = Deno.env.get("SUPABASE_URL");
const savedKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
Deno.env.set("SUPABASE_URL", "https://flow-test.invalid");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "flow-test-key");
Deno.env.set("WIIZE_MESSAGE_ENCRYPTION_KEY", "test-only-encryption-key-not-for-production-123456");
const { run, handleFlowRequest } = await import("../functions/wa-flow-runner/index.ts");
const respond = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
const owner = "owner";
const phone = "5511999990000";
const base = { owner_user_id: owner, waba_connection_id: "connection", conversation_id: "conversation", contact_phone: phone,
  message: "Minha empresa precisa de uma proposta", trigger_type: "flow", agent_id: "selected", flow_execution_id: "execution", flow_node_id: "sdr-node" };
let execution: any;
let node: any;
let session: any;
let sent = 0;
let writes = 0;
let brainCalls = 0;
let blocked = false;
let agentMode = "after_flow";
let provider = "evolution";
let dispatchCalls = 0;
let eligible = true;
let claim = true;
let nextAction = "responder";
const request = (overrides = {}) => new Request("https://flow-test.invalid/functions/v1/sdr-dispatch", {
  method: "POST", headers: { Authorization: "Bearer flow-test-key", "Content-Type": "application/json" }, body: JSON.stringify({ ...base, ...overrides }),
});
function reset() {
  execution = { id: "execution", flow_id: "flow", owner_user_id: owner, user_id: owner, channel: "whatsapp", lead_phone: phone,
    status: "running", current_node_id: "sdr-node", collected_data: { empresa: "Empresa B2B", necessidade: "Proposta" }, entry_data: { text: "Olá" }, node_history: [] };
  node = { id: "sdr-node", node_type: "ai_agent", flow_id: "flow", config: { sdr_agent_id: "selected" } };
  session = { id: "session", agent_id: "selected", owner_user_id: owner, status: "active", phone, waba_connection_id: "connection", memory: {}, replies_received: 3 };
  sent = 0; writes = 0; brainCalls = 0; blocked = false; eligible = true; claim = true; nextAction = "responder"; provider = "evolution"; dispatchCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method || "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.pathname.endsWith("/sdr-dispatch")) { dispatchCalls++; return await handleDispatch(new Request(url, init)); }
    if (url.pathname.endsWith("/sdr-brain")) {
      brainCalls++;
      assertEquals(body.agentId, node.config.sdr_agent_id);
      assertEquals(body.leadContext.flow_context.collected.empresa, "Empresa B2B");
      assertEquals(body.leadContext.flow_context.collected.necessidade, "Proposta");
      return respond({ messages: ["Vamos preparar a proposta."], next_action: nextAction });
    }
    if (url.hostname === "graph.facebook.com" || url.hostname === "evolution-test.invalid") {
      sent++; return respond({ key: { id: "outbound" }, messages: [{ id: "outbound" }] });
    }
    if (method !== "GET") writes++;
    if (url.pathname.endsWith("/user_waba_connections")) return respond([{ owner_user_id: blocked ? "another-owner" : owner, user_id: owner, provider,
      evolution_instance_name: "instance", phone_number_id: "pn", access_token: "test-provider-key" }]);
    if (url.pathname.endsWith("/chat_conversations")) return respond([{ owner_user_id: owner, waba_connection_id: "connection", contact_phone: phone }]);
    if (url.pathname.endsWith("/wa_automation_flows")) return respond([{ owner_user_id: owner, waba_connection_id: "connection" }]);
    if (url.pathname.endsWith("/wa_flow_nodes")) return respond([node]);
    if (url.pathname.endsWith("/wa_flow_executions")) {
      if (method === "PATCH") {
        if (url.searchParams.get("select") === "id" && !claim) return respond([]);
        execution = { ...execution, ...body }; return respond([{ id: "execution" }]);
      }
      return respond([execution]);
    }
    if (url.pathname.endsWith("/sdr_agents")) return respond([
      { id: "other", name: "Outro", whatsapp_number_ids: ["connection"], triggers: { activation: ["inbound_all"] } },
      { id: "selected", name: "Escolhido", objective: "proposta", whatsapp_number_ids: ["connection"], triggers: { activation: [agentMode], reply_delay: "immediate" } },
      { id: "second", name: "Segundo", objective: "reuniao", whatsapp_number_ids: ["connection"], triggers: { activation: ["first_only"], reply_delay: "immediate" } },
    ]);
    if (url.pathname.endsWith("/sdr_check_eligibility")) return respond({ eligible });
    if (url.pathname.endsWith("/sdr_sessions")) {
      if (method === "PATCH") session = { ...session, ...body };
      const filter = url.searchParams.get("agent_id");
      if (filter === "eq.second") return respond([{ ...session, id: "second-session", agent_id: "second", status: "active" }]);
      return respond([session]);
    }
    return respond([]);
  };
  Deno.env.set("EVOLUTION_API_URL", "https://evolution-test.invalid");
  Deno.env.set("EVOLUTION_API_KEY", "test-provider-key");
}

for (const mode of ["after_flow", "first_only", "inbound_all"]) {
  Deno.test(`reached flow selects exact SDR and passes collected data in ${mode} mode`, async () => {
    reset(); agentMode = mode;
    const result = await handleDispatch(request({ flow_context: { empresa: "forged" } }));
    assertEquals(result.status, 200); assertEquals((await result.json()).sent, 1); assertEquals(sent, 1);
    assertEquals(session.memory.flow_context.collected.empresa, "Empresa B2B");
  });
}
Deno.test("cross-tenant connection rejected before any write or AI", async () => {
  reset(); blocked = true; const result = await handleDispatch(request());
  assertEquals(result.status, 403); assertEquals(writes, 0); assertEquals(brainCalls, 0);
});
Deno.test("flow cannot call SDR before reaching its node", async () => {
  reset(); execution.current_node_id = "collect-node";
  assertEquals((await handleDispatch(request())).status, 403); assertEquals(brainCalls, 0);
});
Deno.test("ended flow cannot call its SDR again", async () => {
  reset(); execution.status = "completed";
  assertEquals((await handleDispatch(request())).status, 403); assertEquals(brainCalls, 0);
});
Deno.test("safety eligibility still applies to explicit flow", async () => {
  reset(); eligible = false; await handleDispatch(request()); assertEquals(sent, 0); assertEquals(brainCalls, 0);
});
Deno.test("Meta uses selected SDR with same collected context", async () => {
  reset(); provider = "meta";
  assertEquals((await (await handleDispatch(request())).json()).sent, 1); assertEquals(sent, 1);
});
Deno.test("unauthorized runner cannot activate SDR", async () => {
  reset(); const result = await handleFlowRequest(new Request("https://flow-test.invalid", { method: "POST", body: "{}" }));
  assertEquals(result.status, 401); assertEquals(writes, 0);
});
Deno.test("whole runner-to-dispatch flow waits at SDR without sending downstream message", async () => {
  reset(); agentMode = "after_flow";
  await run({ execution: { ...execution, status: "active" }, nodes: [node, { id: "later", node_type: "end", name: "Fim", config: { end_message: "Não enviar ainda" } }],
    edges: [{ source_node_id: node.id, target_node_id: "later", source_handle: null }], flow: { id: "flow" },
    send: { channel: "whatsapp", provider: "evolution", token: "", phoneNumberId: "pn", to: phone, convId: "conversation", userId: owner, ownerId: owner, connectionId: "connection" },
    leadId: null, runtime: { lastUserText: base.message, lastButtonId: "", lastButtonTitle: "", hasFreshUserInput: true, vars: { empresa: "Empresa B2B", necessidade: "Proposta" } } }, node.id);
  assertEquals(dispatchCalls, 1); assertEquals(sent, 1); assertEquals(execution.status, "awaiting_input"); assertEquals(execution.awaiting_node_id, "sdr-node");
});
Deno.test("concurrent execution claim cannot activate SDR twice", async () => {
  reset(); claim = false;
  await run({ execution: { ...execution, status: "active" }, nodes: [node], edges: [], flow: {}, send: {} as any, leadId: null,
    runtime: { lastUserText: "", lastButtonId: "", lastButtonTitle: "", hasFreshUserInput: false, vars: {} } }, node.id);
  assertEquals(dispatchCalls, 0); assertEquals(sent, 0);
});
Deno.test("automatic inbound cannot compete with a running flow", async () => {
  reset();
  const result = await handleDispatch(request({ trigger_type: "inbound" }));
  assertEquals((await result.json()).sent, 0); assertEquals(brainCalls, 0);
});
Deno.test("missing selected agent never falls back to another SDR", async () => {
  reset(); node.config.sdr_agent_id = "missing";
  await handleDispatch(request({ agent_id: "missing" })); assertEquals(brainCalls, 0); assertEquals(sent, 0);
});
Deno.test("explicit flow respects opt-out and never invokes AI", async () => {
  reset(); const result = await handleDispatch(request({ message: "Pare de mandar mensagens" }));
  assertEquals((await result.json()).opted_out, true); assertEquals(brainCalls, 0);
});
Deno.test("flow can reach a second SDR only after the first completes", async () => {
  reset(); agentMode = "after_flow"; nextAction = "encerrar";
  const second = { ...node, id: "second-node", config: { sdr_agent_id: "second" } };
  const originalMock = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.endsWith("/wa_flow_nodes") && url.searchParams.get("id") === "eq.second-node") return respond([second]);
    if (url.pathname.endsWith("/sdr-brain") && brainCalls === 1) { node = second; nextAction = "responder"; }
    return originalMock(input, init);
  };
  await run({ execution: { ...execution, status: "active" }, nodes: [node, second],
    edges: [{ source_node_id: "sdr-node", target_node_id: "second-node", source_handle: null }], flow: { id: "flow" },
    send: { channel: "whatsapp", provider: "evolution", token: "", phoneNumberId: "pn", to: phone, convId: "conversation", userId: owner, ownerId: owner, connectionId: "connection" },
    leadId: null, runtime: { lastUserText: base.message, lastButtonId: "", lastButtonTitle: "", hasFreshUserInput: true, vars: { empresa: "Empresa B2B", necessidade: "Proposta" } } }, "sdr-node");
  assertEquals(dispatchCalls, 2); assertEquals(brainCalls, 2); assertEquals(execution.awaiting_node_id, "second-node");
});
Deno.test("restore test environment", () => {
  globalThis.fetch = originalFetch;
  if (savedUrl) Deno.env.set("SUPABASE_URL", savedUrl); else Deno.env.delete("SUPABASE_URL");
  if (savedKey) Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", savedKey); else Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
});