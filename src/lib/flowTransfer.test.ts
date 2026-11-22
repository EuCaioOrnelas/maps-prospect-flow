import { beforeEach, describe, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ insert: vi.fn(), remove: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => ({
  insert: (payload: unknown) => api.insert(table, payload),
  delete: () => { const query = { eq: () => query, then: (resolve: (v: unknown) => unknown) => api.remove(table).then(resolve) }; return query; },
}) } }));
import { cleanFlowConfig, FLOW_FILE_MAX_BYTES, importFlowPackage, parseFlowFile, prepareFlowImport, validateFlowPackage, type FlowPackage } from "./flowTransfer";

function fixture(): FlowPackage {
  return { format: "wiize-flow", version: 1, exported_at: "2026-11-22T19:47:00Z",
    flow: { name: "Follow-up", description: "Minha descrição", settings: { api_type: "evolution", channel: "whatsapp", inactivity_reset_enabled: true,
      inactivity_timeout_seconds: 900, inactivity_action: "goto_node", inactivity_target_node_id: "end", inactivity_message: "Voltamos ao menu" } },
    nodes: [{ id: "start", type: "entry", name: "Início", config: { trigger_type: "keyword", keywords: "ajuda", whatsapp_number_id: "other-phone" }, x: 0, y: 0 },
      { id: "end", type: "end", name: "Fim", config: { end_message: "Até logo", nested: { target_node_id: "start" } }, x: 280, y: 200 }],
    edges: [{ source: "start", target: "end", source_handle: "btn_0", target_handle: "in", label: "Sim" }],
    chatweb: { display_name: "Minha equipe", description: null, theme_config: { color: "green" }, widget_config: { position: "right" },
      welcome_message: "Olá", input_placeholder: "Escreva", embed_mode: "both", allowed_domains: ["example.com"], session_ttl_minutes: 1440, disable_policy: "keep_open" },
  };
}
beforeEach(() => { vi.clearAllMocks(); api.insert.mockResolvedValue({ error: null }); api.remove.mockResolvedValue({ error: null }); });
describe("portable graph rules", () => {
  it("preserves messages, positions, settings, conditions and both edge handles", () => {
    const result = parseFlowFile(JSON.stringify(fixture()));
    expect(result.nodes[1]).toEqual(fixture().nodes[1]);
    expect(result.edges[0]).toEqual({ source: "start", target: "end", source_handle: "btn_0", target_handle: "in", label: "Sim" });
    expect(result.flow.settings.inactivity_timeout_seconds).toBe(900);
  });
  it("creates a new draft in the receiving account and never copies connection or active state", () => {
    const result = prepareFlowImport(fixture(), "Cópia", "recipient", "owner");
    expect(result.flow).toMatchObject({ name: "Cópia", user_id: "recipient", owner_user_id: "owner", status: "draft", test_mode: false, whatsapp_number_id: null, waba_connection_id: null });
    expect(result.nodes[0].config).toEqual({ trigger_type: "keyword", keywords: "ajuda" });
  });
  it("regenerates all node identifiers and remaps graph and inactivity references", () => {
    const result = prepareFlowImport(fixture(), "Cópia", "recipient", "recipient");
    expect(result.nodes[0].id).not.toBe("start");
    expect(result.edges[0].source_node_id).toBe(result.nodes[0].id);
    expect(result.edges[0].target_node_id).toBe(result.nodes[1].id);
    expect(result.flow.inactivity_target_node_id).toBe(result.nodes[1].id);
    expect(result.nodes[1].config).toMatchObject({ nested: { target_node_id: result.nodes[0].id } });
  });
  it("drops nested account bindings, credentials and protected media without removing public media", () => {
    expect(cleanFlowConfig({ actions: [{ crm_stage_id: "foreign", url: "https://example.com/hook", headers: { Authorization: "private" } }],
      sdr_agent_id: "other-agent", member_ids: ["other"], api_key: "private", google_account_id: "other",
      private_media: "https://example.com/storage/v1/object/sign/photo?token=private", public_media: "https://example.com/public/photo.jpg", body_text: "Olá" }))
      .toEqual({ actions: [{ url: "https://example.com/hook" }], private_media: "", public_media: "https://example.com/public/photo.jpg", body_text: "Olá" });
  });
  it("retains SDR block identity after removing its original account agent and on subsequent exports", () => {
    const data = fixture(); data.nodes[1] = { ...data.nodes[1], type: "ai_agent", config: { sdr_agent_id: "foreign" } };
    const first = prepareFlowImport(data, "Cópia", "recipient", "recipient");
    expect(first.nodes[1]).toMatchObject({ node_type: "ai_agent", config: { agent_kind: "sdr" } });
    data.nodes[1].config = { agent_kind: "sdr" };
    expect(validateFlowPackage(data).nodes[1].type).toBe("sdr");
  });
  it("preserves ChatWeb appearance but creates a new disabled address without private avatar", () => {
    const result = prepareFlowImport(fixture(), "Cópia", "recipient", "recipient");
    expect(result.chatweb).toMatchObject({ enabled: false, avatar_path: null, theme_config: { color: "green" }, welcome_message: "Olá" });
    expect(result.chatweb?.slug).toMatch(/^importado-/);
  });
  it("rejects malformed files and unsupported versions", () => {
    expect(() => parseFlowFile("not json")).toThrow();
    expect(() => validateFlowPackage({ ...fixture(), version: 2 })).toThrow();
  });
  it("rejects duplicate node identifiers", () => {
    const data = fixture(); data.nodes[1].id = "start";
    expect(() => validateFlowPackage(data)).toThrow(/repetidos/);
  });
  it("rejects paths to missing nodes", () => {
    const data = fixture(); data.edges[0].target = "foreign";
    expect(() => validateFlowPackage(data)).toThrow(/inexistentes/);
  });
  it("rejects missing inactivity targets", () => {
    const data = fixture(); data.flow.settings.inactivity_target_node_id = "foreign";
    expect(() => validateFlowPackage(data)).toThrow(/inatividade/);
  });
  it("enforces the 10 MB, 1000 node and 5000 edge safety bounds", () => {
    expect(FLOW_FILE_MAX_BYTES).toBe(10485760);
    expect(() => parseFlowFile(" ".repeat(FLOW_FILE_MAX_BYTES + 1))).toThrow(/10 MB/);
    expect(() => validateFlowPackage({ ...fixture(), nodes: Array.from({ length: 1001 }, (_, i) => ({ ...fixture().nodes[0], id: String(i) })) })).toThrow();
    expect(() => validateFlowPackage({ ...fixture(), edges: Array.from({ length: 5001 }, () => fixture().edges[0]) })).toThrow();
  });
});
describe("persistence", () => {
  it("saves every node and edge and ChatWeb on the newly created flow", async () => {
    const id = await importFlowPackage(fixture(), "Cópia", "recipient", "recipient");
    expect(api.insert.mock.calls.map(([table]) => table)).toEqual(["wa_automation_flows", "wa_flow_nodes", "wa_flow_edges", "chatweb_configurations"]);
    expect(api.insert.mock.calls[2][1][0].flow_id).toBe(id);
    expect(api.remove).not.toHaveBeenCalled();
  });
  it("deletes only the newly created draft when a graph write fails", async () => {
    api.insert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: "failed" } });
    await expect(importFlowPackage(fixture(), "Cópia", "recipient", "recipient")).rejects.toThrow(/Nenhum fluxo existente/);
    expect(api.remove).toHaveBeenCalledWith("wa_automation_flows");
    expect(api.insert).toHaveBeenCalledTimes(2);
  });
  it("reports cleanup failure rather than claiming the partial draft was removed", async () => {
    api.insert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: "failed" } });
    api.remove.mockResolvedValue({ error: { message: "offline" } });
    await expect(importFlowPackage(fixture(), "Cópia", "recipient", "recipient")).rejects.toThrow(/cópia incompleta/);
  });
});