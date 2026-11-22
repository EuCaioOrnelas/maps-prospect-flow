import { useState, useMemo, useCallback } from "react";
import { MetricSlot } from "@/components/ui/metric-empty";

import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppHeader } from "@/components/layout/AppHeader";
import { MobileNav } from "@/components/layout/MobileNav";
import { BackgroundGlow } from "@/components/layout/BackgroundGlow";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Plus, Sparkles, Workflow, MoreVertical, Play, Pause, Archive,
  Trash2, Copy, FlaskConical, Search, ShoppingCart, HeadphonesIcon,
  Users, FileText, MessageSquare, Megaphone, GraduationCap, Building2,
  Stethoscope, Dumbbell, Car, Utensils, BarChart3, Zap, Clock, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { getFlowTemplate } from "@/data/flowTemplates";
import { useAutoScoreTracking } from "@/hooks/useAutoScoreTracking";
import { useWebhookGate } from "@/hooks/useWebhookGate";
import { ShieldAlert, Globe, Settings2, PowerOff, Repeat, ShieldCheck } from "lucide-react";
import { DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { ActivateChatWebDialog } from "@/components/chatweb/ActivateChatWebDialog";
import { subDays } from "date-fns";
import { FlowTransferDialog } from "@/components/wa-flow/FlowTransferDialog";
import { Download, Upload } from "lucide-react";

const statusLabels: Record<string, { label: string; color: string }> = {
  draft: { label: "Rascunho", color: "bg-muted text-muted-foreground" },
  active: { label: "Ativo", color: "bg-primary/10 text-primary" },
  paused: { label: "Pausado", color: "bg-amber-500/10 text-amber-500" },
  archived: { label: "Arquivado", color: "bg-muted text-muted-foreground/60" },
};

const flowTemplates = [
  { id: "vendas", name: "Funil de Vendas", icon: ShoppingCart, description: "Qualificação → apresentação → oferta → pagamento", prompt: "Crie um funil de vendas completo com qualificação do lead, apresentação do produto, oferta especial e link de pagamento. Inclua follow-up para quem não respondeu." },
  { id: "suporte", name: "Suporte com Triagem", icon: HeadphonesIcon, description: "Triagem automática → resolução → escalonamento", prompt: "Crie um fluxo de suporte ao cliente com triagem automática por tipo de problema, resolução via FAQ e escalonamento para humano quando necessário." },
  { id: "captacao", name: "Captação de Leads", icon: Users, description: "Captar → qualificar → agendar reunião", prompt: "Crie um fluxo para captar leads frios, qualificá-los com perguntas estratégicas e agendar uma reunião com o time de vendas." },
  { id: "proposta", name: "Envio de Proposta", icon: FileText, description: "Gerar proposta → enviar → follow-up", prompt: "Crie um fluxo para envio de proposta comercial personalizada com follow-up automático perguntando se recebeu e se quer fechar." },
  { id: "atendimento", name: "Atendimento Geral", icon: MessageSquare, description: "Menu principal → direcionamento → resolução", prompt: "Crie um fluxo de atendimento geral com menu principal com opções de vendas, suporte, dúvidas e falar com humano." },
  { id: "campanha", name: "Resposta de Campanha", icon: Megaphone, description: "Capturar resposta → engajar → converter", prompt: "Crie um fluxo para responder automaticamente leads que respondem a uma campanha de WhatsApp, engajando e convertendo em venda." },
  { id: "academia", name: "Academia / Fitness", icon: Dumbbell, description: "Planos → aula experimental → matrícula", prompt: "Crie um fluxo para academia com apresentação de planos, agendamento de aula experimental e matrícula online." },
  { id: "imobiliaria", name: "Imobiliária", icon: Building2, description: "Tipo imóvel → filtros → agendamento visita", prompt: "Crie um fluxo para imobiliária com seleção de tipo de imóvel, filtros de localização e preço, e agendamento de visita." },
  { id: "clinica", name: "Clínica / Saúde", icon: Stethoscope, description: "Especialidade → disponibilidade → agendamento", prompt: "Crie um fluxo para clínica médica com seleção de especialidade, verificação de disponibilidade e agendamento de consulta." },
  { id: "escola", name: "Escola / Cursos", icon: GraduationCap, description: "Cursos → informações → matrícula", prompt: "Crie um fluxo para escola ou curso online com apresentação dos cursos, detalhes e processo de matrícula." },
  { id: "restaurante", name: "Restaurante / Delivery", icon: Utensils, description: "Cardápio → pedido → entrega", prompt: "Crie um fluxo para restaurante com apresentação do cardápio por categorias, confirmação de pedido e informações de entrega." },
  { id: "automotivo", name: "Automotivo", icon: Car, description: "Veículos → financiamento → agendamento", prompt: "Crie um fluxo para concessionária com seleção de veículos, simulação de financiamento e agendamento de test drive." },
  { id: "fu_abordagem", name: "Follow-up de Abordagem", icon: Repeat, description: "Abordagem → 3 follow-ups → encerra se responder", prompt: "" },
  { id: "fu_proposta", name: "Follow-up de Proposta", icon: Repeat, description: "Envia proposta → lembretes → urgência", prompt: "" },
  { id: "fu_reativacao", name: "Follow-up de Reativação", icon: Repeat, description: "Reengaja clientes inativos com oferta", prompt: "" },
  { id: "fu_pos_reuniao", name: "Follow-up Pós-Reunião", icon: Repeat, description: "Resumo → próximos passos → nova conversa", prompt: "" },
  { id: "fu_carrinho", name: "Follow-up de Carrinho Abandonado", icon: Repeat, description: "Lembrete → link do pedido → cupom", prompt: "" },
  { id: "seg_atendimento", name: "Seguros: Atendimento", icon: ShieldCheck, description: "Menu → cotação, cliente, sinistro", prompt: "" },
  { id: "seg_auto", name: "Seguros: Cotação Auto", icon: ShieldCheck, description: "Coleta dados do condutor e veículo", prompt: "" },
  { id: "seg_residencial", name: "Seguros: Cotação Residencial", icon: ShieldCheck, description: "Coleta dados do imóvel e coberturas", prompt: "" },
  { id: "seg_vida", name: "Seguros: Cotação Vida", icon: ShieldCheck, description: "Coleta perfil, capital e beneficiários", prompt: "" },
  { id: "seg_empresarial", name: "Seguros: Cotação Empresarial", icon: ShieldCheck, description: "Coleta CNPJ, atividade e tipo de seguro", prompt: "" },
  { id: "seg_sinistro", name: "Seguros: Aviso de Sinistro", icon: ShieldCheck, description: "Emergência → dados → ocorrência → documentos", prompt: "" },
  { id: "seg_renovacao", name: "Seguros: Renovação", icon: ShieldCheck, description: "Aviso de vencimento → lembretes → renovar", prompt: "" },
];

export default function WhatsAppAutomations() {
  const { user, profile, accountOwnerId } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useAutoScoreTracking("whatsapp_automations");
  const { connections: wabaConnections, loading: gateLoading } = useWebhookGate();
  const eligibleWaba = (wabaConnections || []).filter((c) => !!c.webhook_verified_at);
  const hasEligibleWaba = eligibleWaba.length > 0;
  const [showTemplatesDialog, setShowTemplatesDialog] = useState(false);
  const [templateSearch, setTemplateSearch] = useState("");
  const [transfer, setTransfer] = useState<{ flowId?: string } | null>(null);

  const { data: flows = [], isLoading } = useQuery({
    queryKey: ["wa-automation-flows"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wa_automation_flows")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  const filteredTemplates = useMemo(() => {
    if (!templateSearch.trim()) return flowTemplates;
    const q = templateSearch.toLowerCase();
    return flowTemplates.filter(
      (t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
    );
  }, [templateSearch]);

  const createBlankFlow = useMutation({
    mutationFn: async () => {
      const meta = eligibleWaba[0];
      if (!user) throw new Error("Entre na sua conta para criar o fluxo");
      let evo: { id: string } | null = null;
      if (!meta) {
        const { data: evos } = await supabase
          .from("user_waba_connections")
          .select("id")
          .eq("user_id", user.id)
          .eq("provider", "evolution")
          .neq("status", "disconnected")
          .limit(1);
        evo = evos?.[0] ?? null;
      }
      const { data, error } = await supabase
        .from("wa_automation_flows")
        .insert({
          user_id: user.id,
          owner_user_id: accountOwnerId || user.id,
          name: "Novo Fluxo",
          api_type: meta || !evo ? "meta" : "evolution",
          waba_connection_id: meta?.id ?? evo?.id ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => navigate(`/fluxos/${data.id}`),
    onError: (e: any) => toast.error(e?.message || "Erro ao criar fluxo"),
  });

  const deleteFlow = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("wa_automation_flows").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wa-automation-flows"] });
      toast.success("Fluxo excluído");
    },
  });

  const duplicateFlow = useMutation({
    mutationFn: async (flow: any) => {
      const { data, error } = await supabase
        .from("wa_automation_flows")
        .insert({ user_id: user!.id, owner_user_id: accountOwnerId || user!.id, name: `${flow.name} (cópia)`, description: flow.description })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wa-automation-flows"] });
      toast.success("Fluxo duplicado");
    },
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      if (status === "active") {
        const { data: target } = await supabase
          .from("wa_automation_flows")
          .select("api_type, whatsapp_number_id, phone_number_id")
          .eq("id", id)
          .maybeSingle();

        const numberCol = target?.api_type === "meta" ? "phone_number_id" : "whatsapp_number_id";
        const numberVal = target?.api_type === "meta" ? target?.phone_number_id : target?.whatsapp_number_id;

        if (!numberVal) {
          throw new Error("Configure um número de WhatsApp no bloco de Entrada antes de ativar.");
        }

        const { data: existing } = await supabase
          .from("wa_automation_flows")
          .select("id, name")
          .eq("status", "active")
          .eq(numberCol, numberVal)
          .neq("id", id)
          .limit(1);

        if (existing && existing.length > 0) {
          throw new Error(`Este número já tem um fluxo ativo ("${existing[0].name}"). Desative-o antes.`);
        }
      }

      const { error } = await supabase
        .from("wa_automation_flows")
        .update({ status: status as any })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["wa-automation-flows"] });
      toast.success("Status atualizado");
    },
    onError: async (e: any) => {
      const m = String(e?.message || "");
      const rl = m.match(/RATE_LIMIT_WA_FLOW_PUBLISH:(\d+)/);
      if (rl) {
        const { formatRetryAfter } = await import("@/lib/rateLimitFormat");
        toast.error(`Muitas ativações seguidas. Aguarde ${formatRetryAfter(Number(rl[1]))} antes de ativar outro fluxo.`);
        return;
      }
      toast.error(m || "Erro ao atualizar status");
    },
  });

  const createFromTemplate = useMutation({
    mutationFn: async (tpl: typeof flowTemplates[0]) => {
      const template = getFlowTemplate(tpl.id);
      if (!template) {
        // Fallback to AI if no hardcoded template
        navigate(`/fluxos/novo?prompt=${encodeURIComponent(tpl.prompt)}`);
        return null;
      }

      // Create the flow
      const { data: flow, error: flowError } = await supabase
        .from("wa_automation_flows")
        .insert({ user_id: user!.id, owner_user_id: accountOwnerId || user!.id, name: tpl.name, description: tpl.description })
        .select()
        .single();
      if (flowError || !flow) throw flowError;

      // Insert nodes and map temp IDs to real IDs
      const nodeIdMap: Record<string, string> = {};
      for (const node of template.nodes) {
        const { data, error } = await supabase
          .from("wa_flow_nodes")
          .insert({
            flow_id: flow.id,
            node_type: node.type as any,
            name: node.label,
            config: node.config,
            position_x: node.x,
            position_y: node.y,
          })
          .select()
          .single();
        if (error) throw error;
        nodeIdMap[node.id] = data.id;
      }

      // Insert edges
      if (template.edges.length > 0) {
        const edgesToInsert = template.edges.map((e) => ({
          flow_id: flow.id,
          source_node_id: nodeIdMap[e.source],
          target_node_id: nodeIdMap[e.target],
          source_handle: e.sourceHandle || null,
        }));
        const { error } = await supabase.from("wa_flow_edges").insert(edgesToInsert);
        if (error) throw error;
      }

      return { flow, name: tpl.name };
    },
    onSuccess: (result) => {
      if (!result) return;
      queryClient.invalidateQueries({ queryKey: ["wa-automation-flows"] });
      toast.success(`Template "${result.name}" criado!`);
      navigate(`/fluxos/${result.flow.id}`);
    },
    onError: (err) => {
      console.error(err);
      toast.error("Erro ao criar fluxo a partir do template");
    },
  });

  const handleUseTemplate = useCallback((tpl: typeof flowTemplates[0]) => {
    setShowTemplatesDialog(false);
    const loadingToast = toast.loading(`Criando "${tpl.name}"...`);
    createFromTemplate.mutate(tpl, {
      onSettled: () => toast.dismiss(loadingToast),
    });
  }, [createFromTemplate]);

  const [openChoice, setOpenChoice] = useState<any>(null);
  // ---- ChatWeb: configurações ligadas aos mesmos fluxos (sem duplicar) ----
  const [channelFilter, setChannelFilter] = useState<"all" | "whatsapp" | "chatweb">("all");
  const [chatwebFlow, setChatwebFlow] = useState<any>(null);
  const { data: chatwebData } = useQuery({
    queryKey: ["chatweb-list", accountOwnerId || user?.id],
    enabled: !!user,
    queryFn: async () => {
      const owner = accountOwnerId || user!.id;
      const [{ data: cfgs }, { data: stats }] = await Promise.all([
        supabase.from("chatweb_configurations").select("id,flow_id,enabled,slug"),
        supabase.rpc("chatweb_flow_stats", { _owner: owner, _from: subDays(new Date(), 365).toISOString(), _to: new Date(Date.now() + 60_000).toISOString() }),
      ]);
      return { cfgs: cfgs || [], stats: (stats || []) as any[] };
    },
  });
  const chatwebByFlow = useMemo(() => new Map((chatwebData?.cfgs || []).map((c: any) => [c.flow_id, c])), [chatwebData]);
  const flowStats = useCallback((flowId: string, ch: string) => (chatwebData?.stats || []).find((r: any) => r.flow_id === flowId && r.channel === ch), [chatwebData]);
  const hasWhatsApp = (f: any) => (f.channel || "whatsapp") !== "instagram" && !!(f.waba_connection_id || f.phone_number_id || f.whatsapp_number_id);
  const hasChatweb = (f: any) => !!chatwebByFlow.get(f.id)?.enabled;
  const visibleFlows = flows.filter((f: any) => channelFilter === "all" || (channelFilter === "chatweb" ? hasChatweb(f) : hasWhatsApp(f)));
  const disableChatweb = async (flowId: string) => {
    const c: any = chatwebByFlow.get(flowId);
    if (!c) return;
    const { error } = await supabase.from("chatweb_configurations").update({ enabled: false }).eq("id", c.id);
    if (error) return toast.error("Não foi possível desativar o ChatWeb.");
    toast.success("ChatWeb desativado. O fluxo e o histórico foram mantidos.");
    queryClient.invalidateQueries({ queryKey: ["chatweb-list"] });
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const firstName = profile?.name?.split(" ")[0] || "usuário";
  const totalFlows = flows.length;
  const activeFlows = flows.filter((f: any) => f.status === "active").length;
  const draftFlows = flows.filter((f: any) => f.status === "draft").length;

  // Flows estão liberados em todos os planos pagos (Atendimento/Start, Growth, Scale).
  // Limite de 1 fluxo ativo por número já é aplicado em updateStatus().

  return (
    <div className="min-h-screen bg-background flex w-full">
      <AppSidebar profile={profile} />
      <div className="flex-1 flex flex-col lg:ml-[72px]">
        <AppHeader profile={profile} />
        <MobileNav profile={profile} />
        <BackgroundGlow />

        <main className="flex-1 p-4 md:p-6 max-w-5xl mx-auto w-full space-y-8">
          {/* Greeting */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl md:text-3xl font-bold text-foreground">
                Fluxos de Automação
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              {totalFlows > 0
                ? `Você tem ${totalFlows} fluxo${totalFlows > 1 ? "s" : ""} criado${totalFlows > 1 ? "s" : ""}.`
                : "Comece criando seu primeiro fluxo de automação."}
            </p>
            </div>
            <Button variant="outline" onClick={() => setTransfer({})} className="gap-2"><Upload size={16} />Importar fluxo</Button>
          </div>

          {!gateLoading && !hasEligibleWaba && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
              <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <p className="font-semibold text-amber-700 text-sm">Número necessário apenas para ativar no WhatsApp</p>
                <p className="text-xs text-amber-700/80">
                  Você pode criar e editar seus fluxos agora. Conecte e configure um número no bloco de Entrada antes de ativar no WhatsApp.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => navigate("/meta-app")}>Configurar</Button>
            </div>
          )}

          {/* Action Buttons */}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              onClick={() => createBlankFlow.mutate()}
              disabled={createBlankFlow.isPending}
              className="group flex items-center gap-3 p-4 rounded-xl border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-all text-left disabled:opacity-50"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                <Plus size={20} className="text-primary transition-transform duration-300 group-hover:scale-125 group-hover:rotate-90" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Criar novo fluxo</p>
                <p className="text-xs text-muted-foreground">Comece do zero no editor</p>
              </div>
            </button>

            <button
              onClick={() => setShowTemplatesDialog(true)}
              className="group flex items-center gap-3 p-4 rounded-xl border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-all text-left"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                <Workflow size={20} className="text-primary transition-transform duration-300 group-hover:scale-125 group-hover:-rotate-12" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Usar template</p>
                <p className="text-xs text-muted-foreground">{flowTemplates.length} templates prontos</p>
              </div>
            </button>

            <button
              onClick={() => navigate("/fluxos/novo")}
              className="group relative flex items-center gap-3 p-4 rounded-xl border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-all text-left"
            >
              <Badge className="absolute -top-2 right-3 bg-primary text-primary-foreground text-[10px] px-2 py-0.5 shadow-md">
                Recomendado
              </Badge>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0 group-hover:bg-emerald-500/20 transition-colors">
                <svg className="w-5 h-5 transition-transform duration-300 group-hover:scale-125 group-hover:rotate-12" viewBox="0 0 32 32" fill="none">
                  <path d="M16 2L18.5 11.5L28 16L18.5 20.5L16 30L13.5 20.5L4 16L13.5 11.5L16 2Z" fill="#34A853"/>
                  <path d="M25 4L26 7.5L29.5 9L26 10.5L25 14L24 10.5L20.5 9L24 7.5L25 4Z" fill="#34A853" opacity="0.6"/>
                  <path d="M7 22L8 24.5L10.5 25.5L8 26.5L7 29L6 26.5L3.5 25.5L6 24.5L7 22Z" fill="#34A853" opacity="0.5"/>
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Criar com IA ✨</p>
                <p className="text-xs text-muted-foreground">Descreva e gere automaticamente</p>
              </div>
            </button>
          </div>


          {/* Metrics */}
          <div>
            <h2 className="text-lg font-bold text-foreground mb-4">Suas métricas</h2>
            <div className="grid grid-cols-3 gap-3">
              <Card className="border-border">
                <CardContent className="p-4 flex flex-col items-center text-center">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2">
                    <Workflow size={13} /> Fluxos criados
                  </div>
                  <MetricSlot
                    cacheKey="flows:total"
                    loading={isLoading}
                    empty={totalFlows === 0}
                    hint="Preenchido ao criar seu primeiro fluxo."
                    align="center"
                    size="sm"
                    className="min-h-[44px] flex flex-col items-center justify-center"
                  >
                    <p className="text-2xl font-bold text-foreground">{totalFlows}</p>
                  </MetricSlot>
                </CardContent>
              </Card>
              <Card className="border-border">
                <CardContent className="p-4 flex flex-col items-center text-center">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2">
                    <Zap size={13} /> Publicados
                  </div>
                  <MetricSlot
                    cacheKey="flows:ativos"
                    loading={isLoading}
                    empty={activeFlows === 0}
                    hint="Aparece após publicar um fluxo."
                    align="center"
                    size="sm"
                    className="min-h-[44px] flex flex-col items-center justify-center"
                  >
                    <p className="text-2xl font-bold text-foreground">{activeFlows}</p>
                  </MetricSlot>
                </CardContent>
              </Card>
              <Card className="border-border">
                <CardContent className="p-4 flex flex-col items-center text-center">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2">
                    <BarChart3 size={13} /> Rascunhos
                  </div>
                  <MetricSlot
                    cacheKey="flows:rascunhos"
                    loading={isLoading}
                    empty={draftFlows === 0}
                    hint="Mostra fluxos ainda não publicados."
                    align="center"
                    size="sm"
                    className="min-h-[44px] flex flex-col items-center justify-center"
                  >
                    <p className="text-2xl font-bold text-foreground">{draftFlows}</p>
                  </MetricSlot>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Flows list */}
          {flows.length > 0 && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-lg font-bold text-foreground">Seus fluxos</h2>
                <div className="inline-flex rounded-lg border border-border bg-card p-0.5" role="tablist" aria-label="Filtrar por canal">
                  {([["all", "Todos"], ["whatsapp", "WhatsApp"], ["chatweb", "ChatWeb"]] as const).map(([k, l]) => (
                    <button key={k} role="tab" aria-selected={channelFilter === k} onClick={() => setChannelFilter(k)}
                      className={`px-3 h-8 text-sm rounded-md transition-colors ${channelFilter === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              {visibleFlows.length === 0 && (
                <p className="text-sm text-muted-foreground py-8 text-center">Nenhum fluxo neste canal.</p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {visibleFlows.map((flow: any) => {
                  const st = statusLabels[flow.status] || statusLabels.draft;
                  const cw: any = chatwebByFlow.get(flow.id);
                  const web = flowStats(flow.id, "chatweb");
                  const wa = flowStats(flow.id, "whatsapp");
                  return (
                    <Card
                      key={flow.id}
                      className="hover:border-primary/30 transition-colors cursor-pointer group"
                      onClick={() => (chatwebByFlow.get(flow.id) as any)?.enabled ? setOpenChoice(flow) : navigate(`/fluxos/${flow.id}`)}
                    >
                      <CardContent className="p-5">
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold text-foreground truncate">{flow.name}</h3>
                            {flow.description && (
                              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{flow.description}</p>
                            )}
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <Button variant="ghost" size="icon" aria-label={`Opções de ${flow.name}`} className="h-8 w-8 shrink-0">
                                <MoreVertical size={14} />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                              {flow.status === "draft" && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: flow.id, status: "active" })}>
                                  <Play size={14} className="mr-2" /> Ativar
                                </DropdownMenuItem>
                              )}
                              {flow.status === "active" && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: flow.id, status: "paused" })}>
                                  <Pause size={14} className="mr-2" /> Pausar
                                </DropdownMenuItem>
                              )}
                              {flow.status === "paused" && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: flow.id, status: "active" })}>
                                  <Play size={14} className="mr-2" /> Retomar
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              {cw?.enabled ? (
                                <>
                                  <DropdownMenuItem onClick={() => navigate(`/fluxos/${flow.id}/chatweb`)}>
                                    <Settings2 size={14} className="mr-2" /> Configurar ChatWeb
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => disableChatweb(flow.id)}>
                                    <PowerOff size={14} className="mr-2" /> Desativar ChatWeb
                                  </DropdownMenuItem>
                                </>
                              ) : (
                                <DropdownMenuItem onClick={() => setChatwebFlow(flow)}>
                                  <Globe size={14} className="mr-2" /> Transformar em ChatWeb
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setTransfer({ flowId: flow.id })}>
                                <Download size={14} className="mr-2" /> Exportar fluxo
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => duplicateFlow.mutate(flow)}>
                                <Copy size={14} className="mr-2" /> Duplicar
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => updateStatus.mutate({ id: flow.id, status: "archived" })}>
                                <Archive size={14} className="mr-2" /> Arquivar
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => deleteFlow.mutate(flow.id)}
                              >
                                <Trash2 size={14} className="mr-2" /> Excluir
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-3">
                          {hasWhatsApp(flow) && <Badge variant="outline" className="text-[11px] font-medium">WhatsApp</Badge>}
                          {cw?.enabled && (
                            <Badge variant="outline" className="text-[11px] font-medium gap-1 border-primary/40 text-primary">
                              <Globe size={11} /> ChatWeb
                            </Badge>
                          )}
                          {cw?.enabled && hasWhatsApp(flow) && <span className="text-[11px] text-muted-foreground">· 2 canais</span>}
                          {(web || wa) && (
                            <span className="ml-auto text-[11px] text-muted-foreground tabular-nums" title="Atendimentos iniciados nos últimos 12 meses">
                              {Number(wa?.sessions || 0) + Number(web?.sessions || 0)} atendimentos
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between">
                          <Badge className={`${st.color} border-0 text-xs`}>{st.label}</Badge>
                          <span className="text-[11px] text-muted-foreground">
                            {format(new Date(flow.updated_at), "dd MMM yyyy", { locale: ptBR })}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty state */}
          {!isLoading && flows.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="p-12 flex flex-col items-center justify-center text-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Workflow size={28} className="text-primary" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-foreground mb-1">Nenhum fluxo criado</h3>
                  <p className="text-sm text-muted-foreground max-w-md">
                    Crie fluxos de atendimento automático para WhatsApp com mensagens, botões, condições e ações.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </main>

        <FlowTransferDialog open={transfer !== null} flowId={transfer?.flowId} onOpenChange={(open) => { if (!open) setTransfer(null); }} />

        {/* Templates Dialog */}
        <Dialog open={showTemplatesDialog} onOpenChange={setShowTemplatesDialog}>
          <DialogContent className="sm:max-w-[640px] p-0 gap-0 overflow-hidden border-border/50 bg-card max-h-[80vh] flex flex-col">
            <div className="px-6 pt-6 pb-4 border-b border-border shrink-0">
              <h2 className="text-lg font-bold text-foreground mb-1">Templates prontos</h2>
              <p className="text-xs text-muted-foreground mb-3">Escolha um template e a IA irá montar o fluxo completo.</p>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Buscar template..."
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  className="pl-9 h-9 text-sm bg-background"
                />
              </div>
            </div>
            <div className="overflow-y-auto flex-1 p-4 relative">
              <div className="grid grid-cols-2 gap-3">
                {filteredTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => handleUseTemplate(tpl)}
                    disabled={createFromTemplate.isPending}
                    className="group flex items-start gap-3 p-3.5 rounded-xl border border-border bg-background hover:border-primary/40 hover:bg-primary/5 transition-all text-left disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                      <tpl.icon size={16} className="text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-foreground truncate">{tpl.name}</p>
                      <p className="text-[10px] text-muted-foreground leading-relaxed mt-0.5 line-clamp-2">{tpl.description}</p>
                    </div>
                  </button>
                ))}
              </div>
              {filteredTemplates.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-8">Nenhum template encontrado</p>
              )}
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={!!openChoice} onOpenChange={(o) => { if (!o) setOpenChoice(null); }}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>O que você quer abrir?</DialogTitle>
              <DialogDescription>{openChoice?.name} está ativo no WhatsApp e no ChatWeb.</DialogDescription>
            </DialogHeader>
            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              {[
                { icon: Workflow, title: "Canvas do fluxo", desc: "Editar blocos, mensagens e regras.", to: `/fluxos/${openChoice?.id}` },
                { icon: Globe, title: "ChatWeb", desc: "Aparência, link, site, sessões e números.", to: `/fluxos/${openChoice?.id}/chatweb` },
              ].map((o) => (
                <button key={o.title} onClick={() => { setOpenChoice(null); navigate(o.to); }}
                  className="text-left rounded-xl border border-border p-4 hover:border-primary/50 hover:bg-muted/50 transition-colors">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3"><o.icon size={18} /></div>
                  <p className="font-medium text-foreground">{o.title}</p>
                  <p className="text-xs text-muted-foreground mt-1">{o.desc}</p>
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>

        <ActivateChatWebDialog
          flow={chatwebFlow}
          existing={chatwebFlow ? (chatwebByFlow.get(chatwebFlow.id) as any) || null : null}
          onOpenChange={(o) => { if (!o) setChatwebFlow(null); }}
          onDone={() => queryClient.invalidateQueries({ queryKey: ["chatweb-list"] })}
        />

        {/* Loading overlay during template creation */}
        {createFromTemplate.isPending && (
          <div className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Loader2 className="h-8 w-8 text-primary animate-spin" />
            </div>
            <div className="text-center">
              <p className="text-base font-semibold text-foreground">Criando seu fluxo...</p>
              <p className="text-sm text-muted-foreground mt-1">Montando nós e conexões do template</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
