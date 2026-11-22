import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export const FLOW_FILE_MAX_BYTES = 10 * 1024 * 1024;
const nodeTypes = ["entry", "message", "buttons", "condition", "wait", "action", "handoff", "end", "ai_agent", "sdr", "data_collect", "ab_test", "random_split", "google_sheets", "google_calendar", "gmail", "rating", "instagram_entry", "ig_reply_comment", "ig_send_dm"] as const;
const nullableText = z.string().max(100000).nullable().optional();
const settingsSchema = z.object({
  api_type: z.enum(["meta", "evolution"]).default("meta"),
  channel: z.enum(["whatsapp", "instagram", "chatweb"]).default("whatsapp"),
  default_out_of_window_template: z.record(z.unknown()).nullable().optional(),
  inactivity_reset_enabled: z.boolean().default(false),
  inactivity_timeout_seconds: z.number().int().min(60).max(31536000).nullable().optional(),
  inactivity_action: z.enum(["restart", "main_menu", "end", "goto_node"]).nullable().optional(),
  inactivity_target_node_id: nullableText,
  inactivity_message: nullableText,
});
const packageSchema = z.object({
  format: z.literal("wiize-flow"), version: z.literal(1), exported_at: z.string(),
  flow: z.object({ name: z.string().trim().min(1).max(200), description: nullableText, settings: settingsSchema }),
  nodes: z.array(z.object({ id: z.string().min(1).max(200), type: z.enum(nodeTypes), name: z.string().max(200),
    config: z.record(z.unknown()).nullable().transform((v) => v || {}),
    x: z.number().finite().min(-1000000).max(1000000), y: z.number().finite().min(-1000000).max(1000000) })).max(1000),
  edges: z.array(z.object({ source: z.string(), target: z.string(), source_handle: nullableText, target_handle: nullableText, label: nullableText })).max(5000),
  chatweb: z.object({
    display_name: z.string().max(200), description: nullableText,
    theme_config: z.record(z.unknown()), widget_config: z.record(z.unknown()),
    welcome_message: nullableText, input_placeholder: nullableText,
    embed_mode: z.enum(["page", "widget", "both"]), allowed_domains: z.array(z.string().max(253)).max(100),
    session_ttl_minutes: z.number().int().positive().max(525600), disable_policy: z.enum(["keep_open", "close"]),
  }).nullable().optional(),
});
export type FlowPackage = z.infer<typeof packageSchema>;
// Account bindings are deliberately portable placeholders, never usable cross-tenant references.
const excludedKey = /(^(__proto__|prototype|constructor)$|password|secret|token|api_key|authorization|headers|new_cred|^credential|^google_(account_id|connected|email)$|^(user_id|owner_user_id|account_id|waba_connection_id|whatsapp_number_id|phone_number_id|instagram_connection_id|source_id|sdr_agent_id|saved_agent_id|agent_id|stage_id|pipeline_stage_id|crm_stage_id|campaign_id|specific_member_id|member_ids|notify_manager_ids|redirect_flow_id|connection_id|spreadsheet_id|sheet_formatted_id|calendar_id|avatar_path)$)/i;
export function cleanFlowConfig(value: unknown, nodeMap: Record<string, string> = {}, depth = 0): unknown {
  if (depth > 40) throw new Error("O arquivo tem configurações aninhadas demais.");
  if (Array.isArray(value)) return value.map((v) => cleanFlowConfig(v, nodeMap, depth + 1));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !excludedKey.test(key)).map(([key, v]) => [key, cleanFlowConfig(v, nodeMap, depth + 1)]));
  if (typeof value === "string") {
    if (Object.prototype.hasOwnProperty.call(nodeMap, value)) return nodeMap[value];
    if (/^https?:\/\//i.test(value) && /(token=|signature=|apikey=|api_key=|key=|secret=|\/storage\/v1\/object\/(sign|authenticated)\/)/i.test(value)) return "";
  }
  return value;
}

export function validateFlowPackage(input: unknown): FlowPackage {
  const result = packageSchema.safeParse(input);
  if (!result.success) throw new Error("Arquivo incompatível ou danificado. Use um arquivo JSON exportado pela Wiize (versão 1).");
  const data = result.data;
  const ids = new Set(data.nodes.map((n) => n.id));
  if (ids.size !== data.nodes.length) throw new Error("O arquivo contém blocos com identificadores repetidos.");
  if (data.edges.some((e) => !ids.has(e.source) || !ids.has(e.target))) throw new Error("Há caminhos apontando para blocos inexistentes.");
  const target = data.flow.settings.inactivity_target_node_id;
  if (target && !ids.has(target)) throw new Error("O destino de inatividade não está entre os blocos do arquivo.");
  // Normalize malicious/foreign bindings even in files edited outside the app.
  data.nodes = data.nodes.map((n) => ({ ...n, type: n.type === "ai_agent" && (n.config.sdr_agent_id || n.config.agent_kind === "sdr") ? "sdr" : n.type,
    config: cleanFlowConfig(n.config) as Record<string, unknown> }));
  data.flow.settings.default_out_of_window_template = cleanFlowConfig(data.flow.settings.default_out_of_window_template) as Record<string, unknown> | null | undefined;
  if (data.chatweb) data.chatweb = cleanFlowConfig(data.chatweb) as NonNullable<FlowPackage["chatweb"]>;
  return data;
}

export function parseFlowFile(text: string): FlowPackage {
  if (new Blob([text]).size > FLOW_FILE_MAX_BYTES) throw new Error("O arquivo deve ter até 10 MB.");
  let input: unknown;
  try { input = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { throw new Error("Não foi possível ler o arquivo. Selecione um JSON válido exportado pela Wiize."); }
  return validateFlowPackage(input);
}

export async function exportSavedFlow(flowId: string): Promise<FlowPackage> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Entre na sua conta para exportar.");
  const { data: flow, error } = await supabase.from("wa_automation_flows").select("*").eq("id", flowId).single();
  if (error || !flow) throw new Error("Não foi possível carregar o fluxo salvo.");
  // Node policies currently restrict full graph access to its creator. Never silently export an empty shared graph.
  if (flow.user_id !== auth.user.id) throw new Error("A exportação completa deve ser feita pelo usuário que criou este fluxo.");
  const [nodes, edges, web] = await Promise.all([
    supabase.from("wa_flow_nodes").select("*").eq("flow_id", flowId).order("created_at"),
    supabase.from("wa_flow_edges").select("*").eq("flow_id", flowId).order("created_at"),
    supabase.from("chatweb_configurations").select("*").eq("flow_id", flowId).maybeSingle(),
  ]);
  if (nodes.error || edges.error || web.error) throw new Error("Não foi possível ler todas as configurações. Tente novamente.");
  const { data: latest } = await supabase.from("wa_automation_flows").select("updated_at").eq("id", flowId).single();
  if (!latest || latest.updated_at !== flow.updated_at) throw new Error("O fluxo foi alterado durante a exportação. Tente novamente após salvar.");
  return validateFlowPackage({ format: "wiize-flow", version: 1, exported_at: new Date().toISOString(),
    flow: { name: flow.name, description: flow.description, settings: flow },
    nodes: (nodes.data || []).map((n) => ({ id: n.id, type: n.node_type, name: n.name, config: n.config, x: n.position_x, y: n.position_y })),
    edges: (edges.data || []).map((e) => ({ source: e.source_node_id, target: e.target_node_id, source_handle: e.source_handle, target_handle: e.target_handle, label: e.label })),
    chatweb: web.data,
  });
}

export function prepareFlowImport(input: FlowPackage, name: string, userId: string, ownerId: string) {
  const data = validateFlowPackage(input);
  if (!name.trim() || name.trim().length > 200) throw new Error("Informe um nome de até 200 caracteres.");
  const id = crypto.randomUUID();
  const map = Object.fromEntries(data.nodes.map((n) => [n.id, crypto.randomUUID()]));
  const settings = data.flow.settings;
  return {
    flow: { ...settings, id, name: name.trim(), description: data.flow.description, user_id: userId, owner_user_id: ownerId,
      status: "draft" as const, test_mode: false, test_phone: null, waba_connection_id: null, whatsapp_number_id: null, phone_number_id: null, instagram_connection_id: null,
      default_out_of_window_template: (settings.default_out_of_window_template ?? null) as Json,
      inactivity_target_node_id: settings.inactivity_target_node_id ? map[settings.inactivity_target_node_id] : null },
    nodes: data.nodes.map((n) => ({ id: map[n.id], flow_id: id, node_type: n.type === "sdr" ? "ai_agent" as const : n.type, name: n.name,
      config: { ...(cleanFlowConfig(n.config, map) as Record<string, Json>), ...(n.type === "sdr" ? { agent_kind: "sdr" } : {}) } as Json,
      position_x: n.x, position_y: n.y })),
    edges: data.edges.map((e) => ({ flow_id: id, source_node_id: map[e.source], target_node_id: map[e.target], source_handle: e.source_handle || null, target_handle: e.target_handle || null, label: e.label || null })),
    chatweb: data.chatweb ? { ...data.chatweb, flow_id: id, user_id: userId, owner_user_id: ownerId,
      slug: `importado-${id.replace(/-/g, "")}`, enabled: false, avatar_path: null,
      theme_config: data.chatweb.theme_config as Json, widget_config: data.chatweb.widget_config as Json } : null,
  };
}

export async function importFlowPackage(data: FlowPackage, name: string, userId: string, ownerId: string) {
  const payload = prepareFlowImport(data, name, userId, ownerId);
  let attempted = false;
  try {
    attempted = true;
    const flow = await supabase.from("wa_automation_flows").insert(payload.flow);
    if (flow.error) throw flow.error;
    if (payload.nodes.length) {
      const nodes = await supabase.from("wa_flow_nodes").insert(payload.nodes);
      if (nodes.error) throw nodes.error;
    }
    if (payload.edges.length) {
      const edges = await supabase.from("wa_flow_edges").insert(payload.edges);
      if (edges.error) throw edges.error;
    }
    if (payload.chatweb) {
      const web = await supabase.from("chatweb_configurations").insert(payload.chatweb);
      if (web.error) throw web.error;
    }
    return payload.flow.id;
  } catch {
    if (attempted) {
      try {
        const cleanup = await supabase.from("wa_automation_flows").delete().eq("id", payload.flow.id).eq("user_id", userId);
        if (cleanup.error) throw cleanup.error;
      } catch { throw new Error("A importação falhou e não foi possível remover a cópia incompleta. Ela continua desativada; exclua o rascunho antes de tentar novamente."); }
    }
    throw new Error("Não foi possível importar. Nenhum fluxo existente foi alterado. Verifique sua conexão e tente novamente.");
  }
}

export async function downloadFlowFile(data: FlowPackage) {
  const filename = `${data.flow.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 80) || "fluxo"}.wiize-flow.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: data.flow.name }); return; }
    catch (e) { if ((e as DOMException).name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}