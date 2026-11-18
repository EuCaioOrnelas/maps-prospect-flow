import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { agentBrief, handleBrainRequest, isSupportAgent, supportObjectiveCompleted } from "../functions/sdr-brain/index.ts";
import { canResumeSession, isExplicitRejection, isOptOutMessage } from "../functions/sdr-dispatch/index.ts";

Deno.test("support can handle a new request after resolution, but never revive handoff or opt-out", () => {
  assertEquals(canResumeSession({ status: "closed", closed_reason: "objective_completed" }, "suporte", "inbound"), true);
  assertEquals(canResumeSession({ status: "closed", closed_reason: "objective_completed" }, "suporte", "followup"), false);
  assertEquals(canResumeSession({ status: "handoff" }, "suporte"), false);
  assertEquals(canResumeSession({ status: "opted_out" }, "suporte"), false);
});
Deno.test("support cancellation requests are not marketing opt-outs or sales refusals", () => {
  assertEquals(isOptOutMessage("cancelar sinistro", true), false);
  assertEquals(isOptOutMessage("cancelar contrato empresarial", true), false);
  assertEquals(isOptOutMessage("pare de enviar mensagens", true), true);
  assertEquals(isExplicitRejection("não quero contratar", true), false);
  assertEquals(isExplicitRejection("não quero contratar", false), true);
  assertEquals(isExplicitRejection("pode encerrar", true), true);
});

Deno.test("support is selected only by the persisted objective", () => {
  assertEquals(isSupportAgent({ objective: "suporte" }), true);
  assertEquals(isSupportAgent({ objective: "reuniao" }), false);
  assertEquals(isSupportAgent({ name: "Suporte", objective: "proposta" }), false);
});
Deno.test("support resolution requires explicit confirmation, nonempty messages and no handoff", () => {
  assertEquals(supportObjectiveCompleted({ objetivo_concluido: true }, "responder", ["Orientação"]), false);
  assertEquals(supportObjectiveCompleted({ objetivo_concluido: true, resolucao_confirmada: true }, "responder", []), false);
  assertEquals(supportObjectiveCompleted({ objetivo_concluido: true, resolucao_confirmada: true }, "chamar_vendedor", ["Equipe"]), false);
  assertEquals(supportObjectiveCompleted({ objetivo_concluido: true, resolucao_confirmada: true }, "responder", ["Concluído"]), true);
});
Deno.test("support has no commercial catalog even with stale sales configuration", () => {
  const brief = agentBrief({ objective: "suporte", objective_custom: "Orientar sinistros empresariais", operation_mode: "venda_direta", knowledge: { faq_list: [{ question: "Documentos?", answer: "Relato e fotos" }], products_list: [{ name: "PRODUCT_MUST_NOT_LEAK" }] } }, [{ name: "CATALOG_MUST_NOT_LEAK" }]);
  assertEquals(brief.includes("PRODUCT_MUST_NOT_LEAK"), false);
  assertEquals(brief.includes("CATALOG_MUST_NOT_LEAK"), false);
  assertEquals(brief.includes("Orientar sinistros empresariais"), true);
  assertEquals(brief.includes("Relato e fotos"), true);
});
Deno.test("brain rejects unauthenticated callers", async () => {
  Deno.env.set("SUPABASE_URL", "https://support-test.invalid");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-only-key");
  const response = await handleBrainRequest(new Request("https://support-test.invalid", { method: "POST", body: JSON.stringify({ agentId: "agent" }) }));
  assertEquals(response.status, 401);
});
Deno.test("support brain reads saved objective and FAQ, skips agenda/catalog and returns helpful response", async () => {
  const originalFetch = globalThis.fetch;
  const secret = "support-test-master-secret";
  Deno.env.set("AI_CREDENTIALS_SECRET", secret);
  Deno.env.set("SUPABASE_URL", "https://support-test.invalid");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-only-key");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode("test-only-ai-key")));
  const packed = new Uint8Array(iv.length + cipher.length); packed.set(iv); packed.set(cipher, iv.length);
  const encrypted_key = btoa(String.fromCharCode(...packed));
  let calls = 0;
  const response = (value: unknown) => new Response(JSON.stringify(value), { headers: { "Content-Type": "application/json" } });
  try {
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname === "api.openai.com") {
        const body = JSON.parse(String(init?.body));
        assertEquals(body.model, "gpt-4o-mini");
        assertEquals(body.messages[1].content.includes("Orientar sinistros empresariais"), true);
        assertEquals(body.messages[1].content.includes("Relato e fotos"), true);
        calls++;
        const result = calls === 1 ? { estrategia: "Orientar documentos", proxima_acao: "responder", objetivo_concluido: false, resolucao_confirmada: false } : calls === 2 ? { mensagens: ["Para iniciar, reúna o relato e as fotos do ocorrido."], proxima_acao: "responder" } : { aprovado: true, mensagens_finais: ["Para iniciar, reúna o relato e as fotos do ocorrido."] };
        return response({ choices: [{ message: { content: JSON.stringify(result) } }] });
      }
      if (/sdr-agenda|sdr_products|sdr_agent_products/.test(url.pathname)) throw new Error("Support must not read sales or agenda");
      if (url.pathname.endsWith("/sdr_agents")) return response({ id: "agent", owner_user_id: "owner", objective: "suporte", objective_custom: "Orientar sinistros empresariais", operation_mode: "venda_direta", knowledge: { faq_list: [{ question: "Documentos?", answer: "Relato e fotos" }] } });
      if (url.pathname.endsWith("/user_ai_credentials")) return response({ encrypted_key, is_active: true });
      return response(null);
    };
    const result = await handleBrainRequest(new Request("https://support-test.invalid", { method: "POST", headers: { Authorization: "Bearer test-only-key", "Content-Type": "application/json" }, body: JSON.stringify({ agentId: "agent", message: "Como iniciar o sinistro da empresa?", persist: false }) }));
    assertEquals(result.status, 200);
    const data = await result.json();
    assertEquals(data.messages, ["Para iniciar, reúna o relato e as fotos do ocorrido."]);
    assertEquals(data.next_action, "responder");
    assertEquals(calls, 3);
  } finally { globalThis.fetch = originalFetch; Deno.env.delete("AI_CREDENTIALS_SECRET"); }
});
