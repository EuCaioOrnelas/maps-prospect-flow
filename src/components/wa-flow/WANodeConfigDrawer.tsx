import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { invokeGoogle } from "@/lib/googleInvoke";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EntryAudienceFilter } from "./EntryAudienceFilter";
import { WA_TRIGGER_LABELS } from "./triggerDefinitions";

/** Gatilhos que rodam pelo agendador (sem depender de mensagem recebida). */
const SCHEDULED_TRIGGER_TYPES = [
  "no_reply_hours",
  "no_conversation_days",
  "before_appointment",
  "after_appointment",
  "appointment_no_show",
  "stage_entered",
  "score_reached",
  "deal_created",
  "lead_created",
];

const TRIGGER_GROUPS = [
  {
    value: "message",
    label: "Mensagens recebidas",
    description: "Inicia quando o contato fala com você",
    icon: MessageSquare,
    triggers: [
      { value: "any_message", label: WA_TRIGGER_LABELS.any_message, icon: MessageSquare },
      { value: "keyword", label: WA_TRIGGER_LABELS.keyword, icon: KeyRound },
      { value: "campaign_reply", label: WA_TRIGGER_LABELS.campaign_reply, icon: Repeat },
      { value: "first_message", label: WA_TRIGGER_LABELS.first_message, icon: UserPlus },
    ],
  },
  {
    value: "time",
    label: "Tempo e inatividade",
    description: "Inicia automaticamente após um período",
    icon: Clock,
    triggers: [
      { value: "no_reply_hours", label: WA_TRIGGER_LABELS.no_reply_hours, icon: Clock },
      { value: "no_conversation_days", label: WA_TRIGGER_LABELS.no_conversation_days, icon: PowerOff },
    ],
  },
  {
    value: "calendar",
    label: "Compromissos",
    description: "Inicia antes ou depois de um compromisso",
    icon: Calendar,
    triggers: [
      { value: "before_appointment", label: WA_TRIGGER_LABELS.before_appointment, icon: Clock },
      { value: "after_appointment", label: WA_TRIGGER_LABELS.after_appointment, icon: CheckCircle2 },
      { value: "appointment_no_show", label: WA_TRIGGER_LABELS.appointment_no_show, icon: Repeat },
    ],
  },
  {
    value: "crm",
    label: "Eventos do CRM",
    description: "Inicia quando um lead muda no CRM",
    icon: Target,
    triggers: [
      { value: "lead_created", label: WA_TRIGGER_LABELS.lead_created, icon: UserPlus },
      { value: "stage_entered", label: WA_TRIGGER_LABELS.stage_entered, icon: ArrowRight },
      { value: "score_reached", label: WA_TRIGGER_LABELS.score_reached, icon: Target },
      { value: "deal_created", label: WA_TRIGGER_LABELS.deal_created, icon: CheckCircle2 },
    ],
  },
] as const;

function getTriggerGroup(triggerType?: string) {
  return TRIGGER_GROUPS.find((group) => group.triggers.some((trigger) => trigger.value === triggerType));
}
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Trash2, Plus, X, Upload, Info, MessageSquare, Image, FileAudio, Video, FileText, FileUp, AlertTriangle, CheckCircle2, Loader2, ExternalLink, ChevronDown, ChevronUp, KeyRound, BotMessageSquare, Bot, PowerOff, Calendar, Clock, Type, Mail, Bell, UserPlus, ListOrdered, Zap, MousePointerClick, List, Check, Target, ArrowRight, Repeat, ClipboardList, Smartphone, Megaphone, Headset } from "lucide-react";
import { toast } from "sonner";
import { MessageContentBuilder } from "./MessageContentBuilder";
import { IGEntryConfig, IGReplyCommentConfig } from "./InstagramNodeConfig";
import { OutOfWindowTemplateSection } from "./OutOfWindowTemplateSection";
import type { Node, Edge } from "@xyflow/react";
import { cn } from "@/lib/utils";
import googleLogo from "@/assets/icons/google-g-sm.png";
import { useAccountMembers } from "@/hooks/useAccountMembers";
import { useSDRAgents } from "@/hooks/useSDRAgents";
import { useAccountAvailabilities, STATUS_LABEL } from "@/hooks/useMemberAvailability";


function GoogleConnectionBlock({ accounts, selectedAccountId, onSelectAccount, isConnecting, handleConnect, handleDisconnect, label }: {
  accounts: any[]; selectedAccountId?: string; onSelectAccount: (id: string) => void;
  isConnecting: boolean; handleConnect: () => void; handleDisconnect: (id: string) => void; label: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const hasAccounts = accounts.length > 0;
  const selectedEmail = accounts.find((a: any) => a.id === selectedAccountId)?.google_email;

  return (
    <div className="rounded-lg border border-border/50 bg-muted/20 overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 hover:bg-muted/30 transition-colors"
      >
        <div className="flex items-center gap-2">
          <img src={googleLogo} alt="Google" className="w-5 h-5" loading="eager" />
          <span className="text-xs font-medium text-foreground">{hasAccounts ? "Conta conectada" : "Conectar conta"}</span>
        </div>
        <div className="flex items-center gap-2">
          {hasAccounts && selectedEmail ? (
            <span className="text-[10px] text-muted-foreground truncate max-w-[140px]">{selectedEmail}</span>
          ) : !hasAccounts ? (
            <span className="text-[10px] text-primary font-medium">Selecionar</span>
          ) : null}
          <ChevronDown size={12} className={cn("text-muted-foreground transition-transform", isOpen && "rotate-180")} />
        </div>
      </button>

      {isOpen && (
        <div className="px-3 pb-3 space-y-2.5 border-t border-border/30 pt-2.5">
          {hasAccounts && (
            <div className="space-y-1.5">
              {accounts.map((acc: any) => {
                const isSelected = acc.id === selectedAccountId;
                return (
                  <div key={acc.id} className={cn(
                    "flex items-center justify-between p-2 rounded-md border text-xs transition-colors",
                    isSelected ? "border-primary/50 bg-primary/5" : "border-border/30 bg-muted/10 hover:bg-muted/20"
                  )}>
                    <button
                      className="flex items-center gap-2 flex-1 min-w-0 text-left"
                      onClick={() => onSelectAccount(acc.id)}
                    >
                      <div className={cn("w-2 h-2 rounded-full shrink-0", isSelected ? "bg-primary" : "bg-muted-foreground/30")} />
                      <span className="truncate text-foreground">{acc.google_email || `Conta ${accounts.indexOf(acc) + 1} (reconecte para ver email)`}</span>
                      {isSelected && <span className="text-[9px] text-primary ml-auto shrink-0">selecionado</span>}
                    </button>
                    <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive/70 hover:text-destructive shrink-0 ml-1" onClick={() => handleDisconnect(acc.id)} title="Desconectar">
                      <PowerOff size={11} />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          <Button variant="outline" size="sm" className="h-8 text-[10px] gap-1.5 w-full" onClick={handleConnect} disabled={isConnecting}>
            {isConnecting ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
            {hasAccounts ? "Conectar outra conta" : "Conectar conta Google"}
          </Button>
        </div>
      )}
    </div>
  );
}

function useGoogleAuth(queryKeySuffix: string, scopes: string[], initialAccountId?: string) {
  const { user } = useAuth();
  const [isConnecting, setIsConnecting] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(initialAccountId || "");

  // Required scope keyword to filter accounts by integration type
  const scopeFilter = queryKeySuffix === "calendar" ? "calendar" : queryKeySuffix === "gmail" ? "gmail" : "spreadsheets";

  const { data: googleAccounts = [], refetch: refetchTokens } = useQuery({
    queryKey: [`google-tokens-${queryKeySuffix}`, user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("user_google_tokens" as any)
        .select("id, google_email, scopes, token_expires_at")
        .eq("user_id", user!.id);
      // Filter to only accounts that have the matching scope
      return ((data || []) as any[]).filter((acc: any) => {
        const accScopes: string[] = acc.scopes || [];
        return accScopes.some((s: string) => s.includes(scopeFilter));
      });
    },
    enabled: !!user,
    refetchInterval: 5000,
  });

  // Auto-select: prefer initialAccountId, then first account
  useEffect(() => {
    if (googleAccounts.length > 0 && !selectedAccountId) {
      const matchInit = initialAccountId && googleAccounts.find((a: any) => a.id === initialAccountId);
      setSelectedAccountId(matchInit ? initialAccountId : googleAccounts[0].id);
    }
  }, [googleAccounts, selectedAccountId, initialAccountId]);

  const isConnected = googleAccounts.length > 0;
  const selectedAccount = googleAccounts.find((a: any) => a.id === selectedAccountId) || googleAccounts[0];

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-oauth-start", {
        body: { scopes },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, "google-oauth", "width=600,height=700,left=200,top=100");
    } catch (err) {
      console.error("Failed to start OAuth:", err);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async (tokenId: string) => {
    await supabase.from("user_google_tokens" as any).delete().eq("id", tokenId);
    if (selectedAccountId === tokenId) setSelectedAccountId("");
    refetchTokens();
  };

  return { user, googleAccounts, selectedAccount, isConnected, isConnecting, selectedAccountId, setSelectedAccountId, handleConnect, handleDisconnect, refetchTokens };
}

const BASE_VARIABLES = [
  { key: "{nome}", label: "Nome do contato" },
  { key: "{telefone}", label: "Telefone" },
];

function useFlowVariables(nodes?: any[]) {
  const customVars: { key: string; label: string }[] = [];
  if (nodes) {
    for (const n of nodes) {
      if (n.type === "data_collect" && n.data?.config?.fields) {
        for (const f of n.data.config.fields) {
          if (f.variable_name) {
            const k = `{${f.variable_name}}`;
            if (!BASE_VARIABLES.some(v => v.key === k) && !customVars.some(v => v.key === k)) {
              customVars.push({ key: k, label: f.label || f.variable_name });
            }
          }
        }
      }
    }
  }
  return [...BASE_VARIABLES, ...customVars];
}

function VariablesHelper({ variables }: { variables?: { key: string; label: string }[] }) {
  const vars = variables || BASE_VARIABLES;
  return (
    <div className="p-2 rounded-lg border border-border/30 bg-muted/10">
      <p className="text-[10px] font-medium text-muted-foreground mb-1.5">📌 Variáveis disponíveis:</p>
      <div className="flex flex-wrap gap-1">
        {vars.map((v) => (
          <Badge key={v.key} variant="secondary" className="text-[9px] px-1.5 py-0 h-5 font-mono cursor-pointer hover:bg-primary/20"
            onClick={() => navigator.clipboard.writeText(v.key)}
            title={`Clique para copiar: ${v.key}`}
          >
            {v.key}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function GoogleSheetsConfig({ config, updateConfig, renderInfoBanner, allNodes }: { config: any; updateConfig: (k: string, v: any) => void; renderInfoBanner: (t: string) => JSX.Element; allNodes?: any[] }) {
  const { user, googleAccounts, selectedAccount, isConnected, isConnecting, selectedAccountId, setSelectedAccountId, handleConnect, handleDisconnect } = useGoogleAuth("sheets", [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive.file",
  ], config.google_account_id);

  const [isCreating, setIsCreating] = useState(false);
  const [newSheetName, setNewSheetName] = useState("");
  const [newTabName, setNewTabName] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const flowVars = useFlowVariables(allNodes);

  useEffect(() => {
    if (selectedAccount) {
      updateConfig("google_connected", true);
      updateConfig("google_email", selectedAccount.google_email);
      updateConfig("google_account_id", selectedAccountId);
    }
  }, [selectedAccount?.google_email, selectedAccountId]);

  const accountId = selectedAccount?.id as string | undefined;

  const { data: sheetsData, isLoading: loadingSheets, isFetching: fetchingSheets, error: sheetsError, refetch: refetchSheets } = useQuery({
    queryKey: ["google-spreadsheets", user?.id, accountId],
    queryFn: () => invokeGoogle<{ spreadsheets: any[]; warning?: string | null }>("google-list-spreadsheets", {
      user_id: user!.id, google_account_id: accountId,
    }),
    enabled: !!user && isConnected && !!accountId,
    retry: 1,
    staleTime: 60_000,
  });
  const fetchedSheets: any[] = sheetsData?.spreadsheets || [];
  // Keep the selected spreadsheet visible even if Google does not list it.
  const spreadsheets: any[] = config.spreadsheet_id && !fetchedSheets.some((s) => s.id === config.spreadsheet_id)
    ? [{ id: config.spreadsheet_id, name: config.spreadsheet_name || "Planilha selecionada", source: "wiize" }, ...fetchedSheets]
    : fetchedSheets;

  const { data: sheetTabs = [], error: tabsError, refetch: refetchTabs } = useQuery({
    queryKey: ["google-sheet-tabs", user?.id, accountId, config.spreadsheet_id],
    queryFn: async () => {
      const data = await invokeGoogle<{ sheets: any[] }>("google-list-spreadsheets", {
        user_id: user!.id, google_account_id: accountId, action: "get_sheets", spreadsheet_id: config.spreadsheet_id,
      });
      return data?.sheets || [];
    },
    enabled: !!user && isConnected && !!accountId && !!config.spreadsheet_id,
    retry: 1,
  });

  // Default to the first tab when none is chosen yet.
  useEffect(() => {
    if (sheetTabs.length > 0 && (!config.sheet_name || !sheetTabs.some((t: any) => t.title === config.sheet_name))) {
      updateConfig("sheet_name", sheetTabs[0].title);
    }
  }, [sheetTabs]);

  const handleCreateSpreadsheet = async () => {
    if (!newSheetName.trim()) {
      toast.error("Digite um nome para a planilha");
      return;
    }
    setIsCreating(true);
    try {
      const data = await invokeGoogle<{ spreadsheet: any }>("google-list-spreadsheets", {
        user_id: user!.id,
        google_account_id: accountId,
        action: "create",
        title: newSheetName.trim(),
        tab_name: newTabName.trim() || "Dados",
      });
      if (data?.spreadsheet?.id) {
        updateConfig("spreadsheet_id", data.spreadsheet.id);
        updateConfig("spreadsheet_name", data.spreadsheet.name);
        updateConfig("sheet_name", data.spreadsheet.tab_name || newTabName.trim() || "Dados");
        setShowCreate(false);
        setNewSheetName("");
        setNewTabName("");
        refetchSheets();
        refetchTabs();
        toast.success("Planilha criada no seu Google Drive!");
      }
    } catch (err: any) {
      console.error("Failed to create spreadsheet:", err);
      toast.error(`Erro ao criar planilha: ${err?.message || "tente novamente"}`);
    } finally {
      setIsCreating(false);
    }
  };

  const columns = config.columns || [
    { key: "nome", label: "Nome", variable: "{nome}" },
    { key: "telefone", label: "Telefone", variable: "{telefone}" },
  ];

  const addColumn = () => {
    const updated = [...columns, { key: `col_${columns.length}`, label: "", variable: "" }];
    updateConfig("columns", updated);
  };

  const removeColumn = (index: number) => {
    const updated = columns.filter((_: any, i: number) => i !== index);
    updateConfig("columns", updated);
  };

  const updateColumn = (index: number, field: string, value: string) => {
    const updated = columns.map((col: any, i: number) => i === index ? { ...col, [field]: value } : col);
    updateConfig("columns", updated);
  };

  return (
    <div className="space-y-4">
      {renderInfoBanner("Salve os dados do lead automaticamente em uma planilha do Google Sheets. Os dados são adicionados em novas linhas.")}

      {!isConnected && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/20">
          <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-500 leading-relaxed">
            <span className="font-semibold">Conta Google obrigatória.</span> Conecte uma conta abaixo para habilitar a integração com Sheets.
          </p>
        </div>
      )}

      <GoogleConnectionBlock
        accounts={googleAccounts}
        selectedAccountId={selectedAccountId}
        onSelectAccount={setSelectedAccountId}
        isConnecting={isConnecting}
        handleConnect={handleConnect}
        handleDisconnect={(id) => { handleDisconnect(id); updateConfig("google_connected", false); updateConfig("google_email", ""); }}
        label="Google"
      />


      {isConnected && (
        <>
          <div className="space-y-2">
            <Label className="text-xs font-medium">Planilha</Label>
            {sheetsError && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-destructive/5 border border-destructive/20">
                <AlertTriangle size={13} className="text-destructive shrink-0 mt-0.5" />
                <p className="text-[11px] text-destructive leading-relaxed">
                  Não foi possível carregar as planilhas: {(sheetsError as Error).message}
                </p>
              </div>
            )}
            {sheetsData?.warning && !sheetsError && (
              <p className="text-[10px] text-muted-foreground">{sheetsData.warning}</p>
            )}
            {loadingSheets ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <Loader2 size={14} className="animate-spin" /> Carregando planilhas...
              </div>
            ) : spreadsheets.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">Nenhuma planilha encontrada. Crie uma nova abaixo.</p>
            ) : (
              <Select
                value={config.spreadsheet_id || ""}
                onValueChange={(v) => {
                  const selected = spreadsheets.find((s: any) => s.id === v);
                  updateConfig("spreadsheet_id", v);
                  updateConfig("spreadsheet_name", selected?.name || "");
                  updateConfig("sheet_name", "");
                }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Selecionar planilha..." />
                </SelectTrigger>
                <SelectContent>
                  {spreadsheets.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>
                      <span className="truncate">{s.name}</span>
                      {s.source === "wiize" && (
                        <span className="ml-1.5 text-[9px] text-muted-foreground">· usada na Wiize</span>
                      )}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="h-7 text-[10px] gap-1" onClick={() => setShowCreate(!showCreate)}>
                <Plus size={12} /> Nova planilha
              </Button>
              <Button variant="ghost" size="sm" className="h-7 text-[10px] gap-1" onClick={() => refetchSheets()} disabled={fetchingSheets}>
                {fetchingSheets && <Loader2 size={10} className="animate-spin" />} Atualizar lista
              </Button>
              {config.spreadsheet_id && (
                <Button variant="ghost" size="sm" className="h-7 text-[10px]" asChild>
                  <a href={`https://docs.google.com/spreadsheets/d/${config.spreadsheet_id}/edit`} target="_blank" rel="noopener noreferrer">
                    Abrir planilha
                  </a>
                </Button>
              )}
            </div>

            {showCreate && (
              <div className="space-y-2 mt-1 p-3 rounded-lg border border-border/50 bg-muted/10">
                <div className="space-y-1">
                  <Label className="text-[10px] text-muted-foreground">Nome da planilha *</Label>
                  <Input
                    value={newSheetName}
                    onChange={(e) => setNewSheetName(e.target.value)}
                    placeholder="Ex: Leads da campanha"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] text-muted-foreground">Nome da aba (página)</Label>
                  <Input
                    value={newTabName}
                    onChange={(e) => setNewTabName(e.target.value)}
                    placeholder="Ex: Janeiro (padrão: Dados)"
                    className="h-8 text-xs"
                  />
                  <p className="text-[9px] text-muted-foreground">A aba é a página dentro da planilha onde os dados serão inseridos.</p>
                </div>
                <Button size="sm" className="h-8 text-xs w-full" onClick={handleCreateSpreadsheet} disabled={isCreating || !newSheetName.trim()}>
                  {isCreating ? <Loader2 size={12} className="animate-spin" /> : "Criar planilha"}
                </Button>
              </div>
            )}
          </div>

          {config.spreadsheet_id && tabsError && (
            <p className="text-[10px] text-destructive">
              Não foi possível abrir esta planilha: {(tabsError as Error).message}
            </p>
          )}
          {config.spreadsheet_id && sheetTabs.length > 0 && (
            <div className="space-y-2">
              <Label className="text-xs font-medium">Aba (página da planilha)</Label>
              <p className="text-[10px] text-muted-foreground">Selecione em qual aba os dados serão adicionados.</p>
              <Select
                value={config.sheet_name || ""}
                onValueChange={(v) => updateConfig("sheet_name", v)}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Selecionar aba..." />
                </SelectTrigger>
                <SelectContent>
                  {sheetTabs.map((tab: any) => (
                    <SelectItem key={String(tab.id)} value={tab.title}>{tab.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium">Mapeamento de colunas</Label>
              <Button variant="ghost" size="sm" className="h-6 text-[10px] gap-1" onClick={addColumn}>
                <Plus size={10} /> Coluna
              </Button>
            </div>

            <div className="space-y-2">
              {columns.map((col: any, index: number) => (
                <div key={index} className="flex gap-2 items-center">
                  <div className="w-6 h-6 rounded bg-muted flex items-center justify-center text-[9px] font-bold text-muted-foreground shrink-0">
                    {index + 1}
                  </div>
                  <Input
                    value={col.label}
                    onChange={(e) => updateColumn(index, "label", e.target.value)}
                    placeholder="Nome da coluna"
                    className="h-8 text-xs flex-1"
                  />
                  <Select value={col.variable || ""} onValueChange={(v) => updateColumn(index, "variable", v)}>
                    <SelectTrigger className="h-8 text-xs w-32">
                      <SelectValue placeholder="Variável" />
                    </SelectTrigger>
                    <SelectContent>
                      {flowVars.map((v) => (
                        <SelectItem key={v.key} value={v.key}>{v.key} - {v.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive" onClick={() => removeColumn(index)}>
                    <X size={12} />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <VariablesHelper variables={flowVars} />

          {(() => {
            const fKey = `${config.spreadsheet_id}::${config.sheet_name || "Dados"}`;
            const alreadyDone = config.sheet_formatted_id === fKey;
            if (alreadyDone || !config.spreadsheet_id) return null;
            return (
              <div className="flex gap-2 items-start p-2.5 rounded-lg bg-yellow-500/10 border border-yellow-500/30">
                <AlertTriangle size={13} className="text-yellow-500 shrink-0 mt-0.5" />
                <p className="text-[10px] text-yellow-600 dark:text-yellow-400">
                  <strong>Atenção:</strong> Ao salvar, a planilha selecionada será limpa e formatada com os cabeçalhos definidos no mapeamento de colunas. Use uma planilha em branco ou sem dados importantes.
                </p>
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}

function GoogleCalendarConfig({ config, updateConfig, renderInfoBanner, allNodes }: { config: any; updateConfig: (k: string, v: any) => void; renderInfoBanner: (t: string) => JSX.Element; allNodes?: any[] }) {
  const { user, googleAccounts, selectedAccount, isConnected, isConnecting, selectedAccountId, setSelectedAccountId, handleConnect, handleDisconnect } = useGoogleAuth("calendar", [
    "https://www.googleapis.com/auth/calendar",
    "https://www.googleapis.com/auth/calendar.events",
  ], config.google_account_id);

  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const flowVars = useFlowVariables(allNodes);

  useEffect(() => {
    if (selectedAccount) {
      updateConfig("google_connected", true);
      updateConfig("google_email", selectedAccount.google_email);
      updateConfig("google_account_id", selectedAccountId);
    }
  }, [selectedAccount?.google_email, selectedAccountId]);

  const calAccountId = selectedAccount?.id as string | undefined;
  const { data: fetchedCalendars = [], isLoading: loadingCalendars, error: calendarsError, refetch: refetchCalendars } = useQuery({
    queryKey: ["google-calendars", user?.id, calAccountId],
    queryFn: async () => {
      const data = await invokeGoogle<{ calendars: any[] }>("google-list-calendars", {
        user_id: user!.id, google_account_id: calAccountId,
      });
      return data?.calendars || [];
    },
    enabled: !!user && isConnected && !!calAccountId,
    retry: 1,
    staleTime: 60_000,
  });
  // "primary" is always valid in Google Calendar; keep it (and the saved one) selectable.
  const calendars: any[] = (() => {
    const list = [...fetchedCalendars];
    if (!list.some((c) => c.primary || c.id === "primary")) {
      list.unshift({ id: "primary", summary: "Agenda principal", primary: true });
    }
    if (config.calendar_id && config.calendar_id !== "primary" && !list.some((c) => c.id === config.calendar_id)) {
      list.push({ id: config.calendar_id, summary: config.calendar_name || config.calendar_id });
    }
    return list;
  })();
  const primaryCal = calendars.find((c) => c.primary) || calendars[0];
  const selectedCalendarId = config.calendar_id && config.calendar_id !== "primary"
    ? config.calendar_id
    : (primaryCal?.id || "primary");

  const durationOptions = [
    { value: 15, label: "15 minutos" },
    { value: 30, label: "30 minutos" },
    { value: 45, label: "45 minutos" },
    { value: 60, label: "1 hora" },
    { value: 90, label: "1 hora e meia" },
    { value: 120, label: "2 horas" },
    { value: 150, label: "2 horas e meia" },
    { value: 180, label: "3 horas" },
  ];

  const reminderOptions = [
    { value: 5, label: "5 minutos antes" },
    { value: 10, label: "10 minutos antes" },
    { value: 15, label: "15 minutos antes" },
    { value: 30, label: "30 minutos antes" },
    { value: 60, label: "1 hora antes" },
    { value: 120, label: "2 horas antes" },
    { value: 1440, label: "1 dia antes" },
  ];

  return (
    <div className="space-y-4">
      {/* Como funciona - collapsible no topo */}
      <div className="rounded-lg border border-primary/20 bg-primary/5 overflow-hidden">
        <button
          onClick={() => setShowHowItWorks(!showHowItWorks)}
          className="w-full flex items-center justify-between p-3 hover:bg-primary/10 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Info size={14} className="text-primary" />
            <span className="text-[11px] text-primary font-medium">Como funciona</span>
          </div>
          <ChevronDown size={12} className={cn("text-primary transition-transform", showHowItWorks && "rotate-180")} />
        </button>
        {showHowItWorks && (
          <div className="px-3 pb-3 space-y-2">
            <ol className="text-[10px] text-muted-foreground space-y-1.5">
              <li className="flex items-start gap-2">
                <Calendar size={11} className="text-muted-foreground mt-0.5 shrink-0" />
                <span>Selecione a agenda onde o evento será criado</span>
              </li>
              <li className="flex items-start gap-2">
                <Type size={11} className="text-muted-foreground mt-0.5 shrink-0" />
                <span>Configure o nome, duração e descrição do evento</span>
              </li>
              <li className="flex items-start gap-2">
                <Zap size={11} className="text-muted-foreground mt-0.5 shrink-0" />
                <span>Quando o lead passar por aqui, o evento será criado automaticamente</span>
              </li>
              <li className="flex items-start gap-2">
                <Mail size={11} className="text-muted-foreground mt-0.5 shrink-0" />
                <span>O participante receberá um convite por email</span>
              </li>
            </ol>
          </div>
        )}
      </div>

      {!isConnected && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/20">
          <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-500 leading-relaxed">
            <span className="font-semibold">Conta Google obrigatória.</span> Conecte uma conta abaixo para criar eventos no Calendar.
          </p>
        </div>
      )}

      <GoogleConnectionBlock
        accounts={googleAccounts}
        selectedAccountId={selectedAccountId}
        onSelectAccount={setSelectedAccountId}
        isConnecting={isConnecting}
        handleConnect={handleConnect}
        handleDisconnect={(id) => { handleDisconnect(id); updateConfig("google_connected", false); updateConfig("google_email", ""); }}
        label="Google"
      />

      {isConnected && (
        <>
          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <Calendar size={12} className="text-muted-foreground" />
              Agenda
            </Label>
            {loadingCalendars ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <Loader2 size={14} className="animate-spin" /> Carregando agendas...
              </div>
            ) : (
              <>
              {calendarsError && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-destructive/5 border border-destructive/20">
                  <p className="text-[10px] text-destructive leading-relaxed">
                    Não foi possível carregar suas agendas: {(calendarsError as Error).message}
                  </p>
                  <Button variant="ghost" size="sm" className="h-6 text-[10px] shrink-0" onClick={() => refetchCalendars()}>
                    Tentar de novo
                  </Button>
                </div>
              )}
              <Select
                value={selectedCalendarId}
                onValueChange={(v) => {
                  const cal = calendars.find((c: any) => c.id === v);
                  updateConfig("calendar_id", v);
                  updateConfig("calendar_name", cal?.summary || "Principal");
                }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Selecionar agenda..." />
                </SelectTrigger>
                <SelectContent>
                  {calendars.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>
                      <div className="flex items-center gap-2">
                        {c.backgroundColor && (
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.backgroundColor }} />
                        )}
                        <span className="truncate">{c.summary}{c.primary && c.id !== "primary" ? " (Principal)" : ""}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              </>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <Type size={12} className="text-muted-foreground" />
              Nome do evento <span className="text-destructive">*</span>
            </Label>
            <Input
              value={config.event_title || ""}
              onChange={(e) => updateConfig("event_title", e.target.value)}
              placeholder="Ex: Reunião com {nome}"
              className={cn("h-9 text-sm", !config.event_title && "border-destructive/50")}
              required
            />
            {!config.event_title && (
              <p className="text-[10px] text-destructive">Campo obrigatório</p>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <Clock size={12} className="text-muted-foreground" />
              Duração
            </Label>
            <Select
              value={String(config.event_duration || "30")}
              onValueChange={(v) => updateConfig("event_duration", parseInt(v))}
            >
              <SelectTrigger className="h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {durationOptions.map((d) => (
                  <SelectItem key={d.value} value={String(d.value)}>{d.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <FileText size={12} className="text-muted-foreground" />
              Descrição do evento
            </Label>
            <Textarea
              value={config.event_description || ""}
              onChange={(e) => updateConfig("event_description", e.target.value)}
              placeholder={"Lead: {nome}\nTelefone: {telefone}"}
              className="text-sm min-h-[80px]"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <UserPlus size={12} className="text-muted-foreground" />
              Convidar participante (email)
            </Label>
            <Input
              value={config.attendee_email || ""}
              onChange={(e) => updateConfig("attendee_email", e.target.value)}
              placeholder="{email} ou vendas@empresa.com"
              className="h-9 text-sm"
            />
            <p className="text-[10px] text-muted-foreground">
              Use <code className="bg-muted px-1 rounded text-[9px]">{"{email}"}</code> para enviar convite ao lead ou insira um email fixo.
            </p>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <Bell size={12} className="text-muted-foreground" />
              Lembrete
            </Label>
            <Select
              value={String(config.reminder_minutes || "30")}
              onValueChange={(v) => updateConfig("reminder_minutes", parseInt(v))}
            >
              <SelectTrigger className="h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {reminderOptions.map((m) => (
                  <SelectItem key={m.value} value={String(m.value)}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="p-2 rounded-lg border border-border/30 bg-muted/10">
            <p className="text-[10px] font-medium text-muted-foreground mb-1.5 flex items-center gap-1">
              <ListOrdered size={10} className="text-muted-foreground" />
              Variáveis disponíveis:
            </p>
            <div className="flex flex-wrap gap-1">
              {flowVars.map((v) => (
                <Badge key={v.key} variant="secondary" className="text-[9px] px-1.5 py-0 h-5 font-mono cursor-pointer hover:bg-primary/20"
                  onClick={() => navigator.clipboard.writeText(v.key)}
                  title={`Clique para copiar: ${v.key}`}
                >
                  {v.key}
                </Badge>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function EmailChipsInput({ value, onChange, placeholder, max = 5 }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; max?: number }) {
  const [inputValue, setInputValue] = useState("");

  const addEmail = () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) { toast.error("Email inválido"); return; }
    if (value.includes(trimmed)) { toast.error("Email já adicionado"); return; }
    if (value.length >= max) { toast.error(`Máximo de ${max} emails`); return; }
    onChange([...value, trimmed]);
    setInputValue("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addEmail();
    }
    if (e.key === "Backspace" && !inputValue && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1 min-h-0">
        {value.map((email, i) => (
          <Badge key={i} variant="secondary" className="text-[10px] gap-1 px-1.5 h-5">
            {email}
            <button onClick={() => onChange(value.filter((_, idx) => idx !== i))} className="hover:text-destructive">
              <X size={9} />
            </button>
          </Badge>
        ))}
      </div>
      {value.length < max && (
        <Input
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={addEmail}
          placeholder={placeholder || "Digite o email e pressione Enter"}
          className="h-8 text-xs"
        />
      )}
      <p className="text-[9px] text-muted-foreground">
        Digite o email e pressione Enter para adicionar (máx. {max})
      </p>
    </div>
  );
}

function GmailConfig({ config, updateConfig, renderInfoBanner }: { config: any; updateConfig: (k: string, v: any) => void; renderInfoBanner: (t: string) => JSX.Element }) {
  const { user, googleAccounts, selectedAccount, isConnected, isConnecting, selectedAccountId, setSelectedAccountId, handleConnect, handleDisconnect } = useGoogleAuth("gmail", [
    "https://www.googleapis.com/auth/gmail.send",
  ], config.google_account_id);

  const [showHowItWorks, setShowHowItWorks] = useState(false);

  useEffect(() => {
    if (selectedAccount) {
      updateConfig("google_connected", true);
      updateConfig("google_email", selectedAccount.google_email);
      updateConfig("google_account_id", selectedAccountId);
    }
  }, [selectedAccount?.google_email, selectedAccountId]);

  const ccEmails: string[] = Array.isArray(config.email_cc) ? config.email_cc : (config.email_cc ? [config.email_cc] : []);
  const bccEmails: string[] = Array.isArray(config.email_bcc) ? config.email_bcc : (config.email_bcc ? [config.email_bcc] : []);

  const [sendingTest, setSendingTest] = useState(false);
  const sendTestEmail = async () => {
    const to = selectedAccount?.google_email;
    if (!to) { toast.error("Reconecte a conta Google para ver o e-mail dela"); return; }
    const sample: Record<string, string> = { nome: "Maria Exemplo", telefone: "(11) 99999-0000", email: to, empresa: "Empresa Exemplo" };
    const fill = (s: string) => (s || "").replace(/\{(\w+)\}/g, (m, k) => sample[k] ?? m);
    setSendingTest(true);
    try {
      const body = fill(config.email_body || "");
      await invokeGoogle("gmail-send-action", {
        user_id: user?.id,
        google_account_id: selectedAccount?.id,
        to,
        subject: `[Teste] ${fill(config.email_subject || "")}`,
        ...(config.email_html ? { body_html: body } : { body_text: body }),
      });
      toast.success(`E-mail de teste enviado para ${to}`);
    } catch (err: any) {
      toast.error(`Não foi possível enviar: ${err?.message || "tente novamente"}`);
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Como funciona - collapsible no topo */}
      <div className="rounded-lg border border-primary/20 bg-primary/5 overflow-hidden">
        <button
          onClick={() => setShowHowItWorks(!showHowItWorks)}
          className="w-full flex items-center justify-between p-3 hover:bg-primary/10 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Info size={14} className="text-primary" />
            <span className="text-[11px] text-primary font-medium">Como funciona</span>
          </div>
          <ChevronDown size={12} className={cn("text-primary transition-transform", showHowItWorks && "rotate-180")} />
        </button>
        {showHowItWorks && (
          <div className="px-3 pb-3 space-y-2">
            <ol className="text-[10px] text-muted-foreground space-y-1.5">
              <li className="flex items-start gap-2">
                <Mail size={11} className="text-muted-foreground mt-0.5 shrink-0" />
                <span>Conecte sua conta Gmail acima</span>
              </li>
              <li className="flex items-start gap-2">
                <Type size={11} className="text-muted-foreground mt-0.5 shrink-0" />
                <span>Configure destinatário, assunto e corpo do email</span>
              </li>
              <li className="flex items-start gap-2">
                <Zap size={11} className="text-muted-foreground mt-0.5 shrink-0" />
                <span>Use variáveis para personalizar cada email</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={11} className="text-muted-foreground mt-0.5 shrink-0" />
                <span>O email será enviado pela sua conta e aparecerá nos "Enviados"</span>
              </li>
            </ol>
          </div>
        )}
      </div>

      {!isConnected && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/5 border border-amber-500/20">
          <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-500 leading-relaxed">
            <span className="font-semibold">Conta Google obrigatória.</span> Conecte uma conta abaixo para enviar e-mails pelo Gmail.
          </p>
        </div>
      )}

      <GoogleConnectionBlock
        accounts={googleAccounts}
        selectedAccountId={selectedAccountId}
        onSelectAccount={setSelectedAccountId}
        isConnecting={isConnecting}
        handleConnect={handleConnect}
        handleDisconnect={(id) => { handleDisconnect(id); updateConfig("google_connected", false); updateConfig("google_email", ""); }}
        label="Gmail"
      />

      {isConnected && (
        <>
          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <Mail size={12} className="text-muted-foreground" />
              Destinatário (Para)
            </Label>
            <Input
              value={config.email_to || ""}
              onChange={(e) => updateConfig("email_to", e.target.value)}
              placeholder="{email} ou vendas@suaempresa.com"
              className="h-9 text-sm"
            />
            <p className="text-[10px] text-muted-foreground">
              Use <code className="bg-muted px-1 rounded text-[9px]">{"{email}"}</code> para enviar ao lead ou um email fixo.
            </p>
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <UserPlus size={12} className="text-muted-foreground" />
              Cópia (CC)
            </Label>
            <EmailChipsInput
              value={ccEmails}
              onChange={(v) => updateConfig("email_cc", v)}
              placeholder="gerente@empresa.com"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <UserPlus size={12} className="text-muted-foreground" />
              Cópia oculta (CCO)
            </Label>
            <EmailChipsInput
              value={bccEmails}
              onChange={(v) => updateConfig("email_bcc", v)}
              placeholder="registro@empresa.com"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <Type size={12} className="text-muted-foreground" />
              Assunto do email
            </Label>
            <Input
              value={config.email_subject || ""}
              onChange={(e) => updateConfig("email_subject", e.target.value)}
              placeholder="Novo lead: {nome} - {empresa}"
              className="h-9 text-sm"
            />
          </div>

          <div className="flex items-center justify-between py-1">
            <Label className="text-xs flex items-center gap-1.5">
              <FileText size={12} className="text-muted-foreground" />
              Enviar como HTML
            </Label>
            <Switch
              checked={config.email_html || false}
              onCheckedChange={(v) => updateConfig("email_html", v)}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-medium flex items-center gap-1.5">
              <FileText size={12} className="text-muted-foreground" />
              {config.email_html ? "Código HTML do email" : "Corpo do email"}
            </Label>
            <Textarea
              value={config.email_body || ""}
              onChange={(e) => updateConfig("email_body", e.target.value)}
              placeholder={config.email_html
                ? '<html>\n<body>\n  <h1>Olá {nome}!</h1>\n  <p>Novo lead capturado.</p>\n</body>\n</html>'
                : "Olá!\n\nNovo lead capturado:\n\n📋 Nome: {nome}\n📱 Tel: {telefone}\n📧 Email: {email}"}
              className={cn("text-sm min-h-[120px]", config.email_html && "font-mono text-xs")}
              spellCheck={!config.email_html}
            />
            {config.email_html && (
              <p className="text-[10px] text-muted-foreground">
                Cole seu código HTML completo. Variáveis como <code className="bg-muted px-1 rounded text-[9px]">{"{nome}"}</code> serão substituídas automaticamente.
              </p>
            )}
          </div>

          <VariablesHelper />

          <div className="p-3 rounded-lg border border-border/50 bg-muted/10 space-y-2">
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Envie um e-mail de teste para <span className="font-medium text-foreground">{selectedAccount?.google_email || "sua conta"}</span> e confira como ele chega. As variáveis aparecem com valores de exemplo.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs w-full gap-1.5"
              disabled={sendingTest || !config.email_subject?.trim()}
              onClick={sendTestEmail}
            >
              {sendingTest ? <Loader2 size={12} className="animate-spin" /> : <Mail size={12} />}
              Enviar e-mail de teste
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function EntryNodeConfig({ config, updateConfig, renderInfoBanner }: { config: any; updateConfig: (k: string, v: any) => void; renderInfoBanner: (t: string) => JSX.Element }) {
  const { user } = useAuth();
  const [templateSearch, setTemplateSearch] = useState("");
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [reopenTemplates, setReopenTemplates] = useState<any[]>([]);
  const [tokenExpired, setTokenExpired] = useState(false);
  const selectedTriggerGroup = getTriggerGroup(config.trigger_type);

  // Números disponíveis para o fluxo:
  // - Marketing (Meta Cloud API): conexões WABA ativas
  // - Atendimento (QR code): conexões Evolution conectadas
  const { data: numbers = [] } = useQuery({
    queryKey: ["wa-numbers-for-flow", user?.id],
    queryFn: async () => {
      const { data: conns } = await supabase
        .from("user_waba_connections")
        .select("id, provider, waba_id, access_token, phone_number_id, display_phone_number, status, nickname, evolution_instance_name, evolution_state, profile_name")
        .eq("user_id", user!.id);

      const rows = (conns || []) as any[];

      const metaOptions = rows
        .filter((c) => (c.provider || "meta") === "meta" && c.status === "active")
        .map((conn: any) => ({
          id: `meta:${conn.id}`,
          phone_number: conn.display_phone_number,
          name: conn.nickname || conn.display_phone_number || conn.phone_number_id,
          api_tier: "meta",
          api_type: "meta" as const,
          source_id: conn.id,
          phone_number_id: conn.phone_number_id,
          waba_connection_id: conn.id,
          display_phone_number: conn.display_phone_number,
          access_token: conn.access_token,
          waba_id: conn.waba_id,
        }));

      const evoOptions = rows
        .filter((c) => c.provider === "evolution" && c.status !== "disconnected")
        .map((conn: any) => ({
          id: `evolution:${conn.id}`,
          phone_number: conn.display_phone_number,
          name: conn.nickname || conn.profile_name || conn.display_phone_number || "Número de Atendimento",
          api_tier: "evolution",
          api_type: "evolution" as const,
          source_id: conn.id,
          phone_number_id: null,
          waba_connection_id: conn.id,
          display_phone_number: conn.display_phone_number,
          access_token: null,
          waba_id: null,
        }));

      return [...metaOptions, ...evoOptions];
    },
    enabled: !!user,
  });

  const selectedNumber = numbers.find((n: any) => n.id === config.whatsapp_number_id);
  const isMeta = selectedNumber?.api_type === "meta";
  const isEvolution = selectedNumber?.api_type === "evolution";

  const wabaConn = isMeta && selectedNumber
    ? {
        id: selectedNumber.waba_connection_id,
        waba_id: selectedNumber.waba_id,
        access_token: selectedNumber.access_token,
        phone_number_id: selectedNumber.phone_number_id,
        display_phone_number: selectedNumber.display_phone_number,
      }
    : null;

  // Fetch templates when Meta number selected
  useEffect(() => {
    if (!wabaConn || !isMeta) {
      setReopenTemplates([]);
      setTokenExpired(false);
      return;
    }
    const fetchTemplates = async () => {
      setLoadingTemplates(true);
      setTokenExpired(false);
      try {
        const { data, error } = await supabase.functions.invoke("meta-fetch-templates", {
          body: { waba_id: wabaConn.waba_id, access_token: wabaConn.access_token },
        });
        if (error) {
          const errStr = typeof error === 'object' && error.message ? error.message : String(error);
          if (errStr.includes("Session has expired") || errStr.includes("OAuthException") || errStr.includes("access token")) {
            setTokenExpired(true);
            return;
          }
        }
        if (data?.error) {
          const details = data?.details?.error;
          if (details?.code === 190 || details?.error_subcode === 463) {
            setTokenExpired(true);
            return;
          }
        }
        if (data?.templates) {
          setReopenTemplates(data.templates.filter((t: any) => t.status === "APPROVED"));
        }
      } catch (e) {
        console.error("Failed to fetch reopen templates:", e);
      } finally {
        setLoadingTemplates(false);
      }
    };
    fetchTemplates();
  }, [wabaConn?.id, isMeta]);

  const { data: campaigns = [] } = useQuery({
    queryKey: ["wa-campaigns-for-trigger", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const [outbound, meta] = await Promise.all([
        supabase.from("whatsapp_campaigns").select("id, name, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
        supabase.from("meta_campaigns").select("id, campaign_name, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
      ]);
      return [
        ...(meta.data || []).map((c) => ({ id: c.id, name: c.campaign_name, status: c.status, created_at: c.created_at })),
        ...(outbound.data || []).map((c) => ({ id: c.id, name: c.name, status: c.status, created_at: c.created_at })),
      ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 50);
    },
    enabled: !!user && config.trigger_type === "campaign_reply",
  });

  const { data: triggerStages = [] } = useQuery({
    queryKey: ["wa-trigger-stages", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("pipeline_stages").select("id,name,position").order("position");
      return data || [];
    },
    enabled: !!user && config.trigger_type === "stage_entered",
  });

  const filteredReopenTemplates = reopenTemplates.filter((t: any) =>
    t.name?.toLowerCase().includes(templateSearch.toLowerCase())
  );


  return (
    <div className="space-y-4">
      {renderInfoBanner("Defina como o lead entra neste fluxo e qual número será utilizado.")}

      {/* Number selection - only connected */}
      <div className="space-y-2">
        <Label className="flex items-center gap-1.5 text-xs font-medium">
          <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-primary">
            <Smartphone size={12} />
          </span>
          Número do WhatsApp
        </Label>
        <Select
          value={config.whatsapp_number_id || ""}
          onValueChange={(v) => {
            const num = numbers.find((n: any) => n.id === v);
            const numIsMeta = num?.api_type === "meta";
            updateConfig("whatsapp_number_id", v);
            updateConfig("whatsapp_number_name", num?.name || num?.display_phone_number || num?.phone_number || "");
            updateConfig("api_type", numIsMeta ? "meta" : "evolution");
            updateConfig("waba_connection_id", num?.waba_connection_id || null);
            updateConfig("phone_number_id", num?.phone_number_id || null);
            updateConfig("source_id", num?.source_id || null);
            updateConfig("reopen_template_name", "");
          }}
        >
          <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar número..." /></SelectTrigger>
          <SelectContent>
            {numbers.length === 0 && (
              <div className="px-3 py-2 text-xs text-muted-foreground">Nenhum número conectado</div>
            )}
            {numbers.map((n: any) => (
              <SelectItem key={n.id} value={n.id}>
                <div className="flex items-center gap-2">
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${n.api_type === "meta" ? "bg-primary/10 text-primary" : "bg-emerald-500/10 text-emerald-600"}`}>
                    {n.api_type === "meta" ? <Megaphone size={11} /> : <Headset size={11} />}
                  </span>
                  <span>{n.name || n.display_phone_number || n.phone_number}</span>
                  <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded ${n.api_type === "meta" ? "bg-primary/10 text-primary" : "bg-emerald-500/10 text-emerald-600"}`}>
                    {n.api_type === "meta" ? "Número de Marketing" : "Número de Atendimento"}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Meta API info */}
      {selectedNumber && isMeta && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-primary/5 border border-primary/20">
          <Info size={14} className="text-primary shrink-0 mt-0.5" />
          <p className="text-[11px] text-primary leading-relaxed">
            <span className="font-semibold">API Oficial Meta</span> — Requer template HSM aprovado para reabrir conversas após 24h.
          </p>
        </div>
      )}

      {selectedNumber && isEvolution && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
          <Info size={14} className="text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-[11px] text-emerald-700 leading-relaxed">
            <span className="font-semibold">Número de Atendimento</span> — o fluxo responde só a quem já falou com você.
            Blocos de botões viram opções numeradas e o cliente responde com o número da opção.
          </p>
        </div>
      )}

      {/* Reopen template - fetch from Meta API */}
      {selectedNumber && isMeta && (
        <div className="space-y-2 p-3 rounded-lg border border-primary/20 bg-primary/5">
          <Label className="text-xs font-medium text-primary">Template de reabertura (24h)</Label>
          <p className="text-[10px] text-muted-foreground">
            Selecione o template aprovado que será usado para reabrir a conversa após 24h de inatividade.
          </p>
          {tokenExpired ? (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-destructive/10 border border-destructive/20">
              <AlertTriangle size={14} className="text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-[11px] text-destructive font-medium">Token da Meta expirado</p>
                <p className="text-[10px] text-muted-foreground">
                  Reconecte seu número na seção <span className="font-semibold">Números → API Oficial</span> para renovar o acesso e carregar os templates.
                </p>
              </div>
            </div>
          ) : loadingTemplates ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
              <Loader2 size={14} className="animate-spin" /> Carregando templates...
            </div>
          ) : (
            <>
              <Input
                value={templateSearch}
                onChange={(e) => setTemplateSearch(e.target.value)}
                placeholder="Buscar template..."
                className="h-8 text-xs"
              />
              <div className="max-h-[180px] overflow-y-auto space-y-1 mt-1">
                {filteredReopenTemplates.length === 0 && (
                  <div className="py-3 flex flex-col items-center gap-2">
                    <p className="text-[10px] text-muted-foreground text-center">
                      {templateSearch ? "Nenhum template encontrado" : "Nenhum template aprovado disponível"}
                    </p>
                    {!templateSearch && wabaConn?.waba_id && (
                      <a
                        href={`https://business.facebook.com/wa/manage/message-templates/?waba_id=${wabaConn.waba_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                      >
                        Criar template na Meta →
                      </a>
                    )}
                  </div>
                )}
                {filteredReopenTemplates.map((t: any) => (
                  <button
                    key={t.name}
                    onClick={() => {
                      updateConfig("reopen_template_name", t.name);
                      updateConfig("reopen_template_language", t.language);
                      updateConfig("reopen_template_category", t.category);
                    }}
                    className={cn(
                      "w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors",
                      config.reopen_template_name === t.name
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border/40 bg-card hover:border-primary/30 text-muted-foreground"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-foreground">{t.name}</span>
                      <Badge variant="secondary" className="text-[8px] h-4">{t.category}</Badge>
                    </div>
                    <p className="text-[9px] text-muted-foreground mt-0.5">{t.language}</p>
                  </button>
                ))}
              </div>
              {config.reopen_template_name && (
                <div className="flex items-center gap-2 mt-1 p-2 rounded bg-primary/10 border border-primary/20">
                  <CheckCircle2 size={12} className="text-primary shrink-0" />
                  <span className="text-[10px] text-foreground font-medium truncate">{config.reopen_template_name}</span>
                  <button onClick={() => { updateConfig("reopen_template_name", ""); updateConfig("reopen_template_language", ""); }} className="ml-auto">
                    <X size={12} className="text-muted-foreground hover:text-destructive" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Trigger type */}
      <div className="space-y-3 rounded-lg border border-border/60 bg-card p-3">
        <div>
          <Label className="text-xs font-semibold">Quando o fluxo deve começar?</Label>
          <p className="mt-0.5 text-[10px] text-muted-foreground">Escolha primeiro o tipo de evento e depois a ação específica.</p>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-medium text-muted-foreground">1. Categoria</Label>
          <Select
            value={selectedTriggerGroup?.value || ""}
            onValueChange={(groupValue) => {
              const group = TRIGGER_GROUPS.find((item) => item.value === groupValue);
              const firstTrigger = group?.triggers[0];
              if (firstTrigger) updateConfig("trigger_type", firstTrigger.value);
            }}
          >
            <SelectTrigger className="h-10 text-sm">
              <SelectValue placeholder="Selecione uma categoria">
                {selectedTriggerGroup && (
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <selectedTriggerGroup.icon className="h-4 w-4" />
                    </span>
                    <span className="truncate font-medium">{selectedTriggerGroup.label}</span>
                  </span>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent className="p-1.5">
              {TRIGGER_GROUPS.map((group) => (
                <SelectItem
                  key={group.value}
                  value={group.value}
                  className="group my-0.5 min-h-12 rounded-md py-2 pl-10 pr-2 focus:bg-muted focus:text-foreground data-[state=checked]:bg-primary/10 data-[state=checked]:text-foreground [&>span:first-child]:left-3 [&>span:first-child]:h-4 [&>span:first-child]:w-4 [&>span:first-child]:rounded-[4px] [&>span:first-child]:border [&>span:first-child]:border-border [&>span:first-child]:bg-background data-[state=checked]:[&>span:first-child]:border-primary data-[state=checked]:[&>span:first-child]:bg-primary data-[state=checked]:[&>span:first-child]:text-primary-foreground [&>span:first-child_svg]:h-3 [&>span:first-child_svg]:w-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <group.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 py-0.5">
                      <p className="text-xs font-semibold leading-4">{group.label}</p>
                      <p className="text-[9px] leading-4 text-muted-foreground">{group.description}</p>
                    </div>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selectedTriggerGroup && (
          <div className="space-y-1">
            <Label className="text-[10px] font-medium text-muted-foreground">2. Gatilho</Label>
            <Select value={config.trigger_type || ""} onValueChange={(v) => updateConfig("trigger_type", v)}>
              <SelectTrigger className="h-10 text-sm">
                <SelectValue placeholder="Selecione o gatilho">
                  {(() => {
                    const selectedTrigger = selectedTriggerGroup.triggers.find((trigger) => trigger.value === config.trigger_type);
                    if (!selectedTrigger) return null;
                    const TriggerIcon = selectedTrigger.icon;
                    return (
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <TriggerIcon className="h-4 w-4" />
                        </span>
                        <span className="truncate font-medium">{selectedTrigger.label}</span>
                      </span>
                    );
                  })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="p-1.5">
                {selectedTriggerGroup.triggers.map((trigger) => {
                  const TriggerIcon = trigger.icon;
                  return (
                    <SelectItem
                      key={trigger.value}
                      value={trigger.value}
                      className="group my-0.5 h-11 rounded-md pl-10 pr-2 focus:bg-muted focus:text-foreground data-[state=checked]:bg-primary/10 data-[state=checked]:text-foreground [&>span:first-child]:left-3 [&>span:first-child]:h-4 [&>span:first-child]:w-4 [&>span:first-child]:rounded-[4px] [&>span:first-child]:border [&>span:first-child]:border-border [&>span:first-child]:bg-background data-[state=checked]:[&>span:first-child]:border-primary data-[state=checked]:[&>span:first-child]:bg-primary data-[state=checked]:[&>span:first-child]:text-primary-foreground [&>span:first-child_svg]:h-3 [&>span:first-child_svg]:w-3"
                    >
                      <span className="flex items-center gap-2.5 font-medium">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <TriggerIcon className="h-4 w-4" />
                        </span>
                        {trigger.label}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {config.trigger_type === "no_reply_hours" && (
        <div className="space-y-2">
          <Label className="text-xs">Horas sem resposta do lead</Label>
          <Input
            type="number"
            min={1}
            value={config.no_reply_hours ?? 24}
            onChange={(e) => updateConfig("no_reply_hours", e.target.value)}
            className="h-9 text-sm"
          />
          <p className="text-[10px] text-muted-foreground">
            O fluxo inicia quando sua última mensagem enviada ainda não recebeu resposta do lead nesse tempo.
          </p>
        </div>
      )}

      {config.trigger_type === "no_conversation_days" && (
        <div className="space-y-2">
          <Label className="text-xs">Dias sem nenhuma mensagem</Label>
          <Input
            type="number"
            min={1}
            value={config.no_conversation_days ?? 7}
            onChange={(e) => updateConfig("no_conversation_days", e.target.value)}
            className="h-9 text-sm"
          />
          <p className="text-[10px] text-muted-foreground">Reativa conversas paradas, independente de quem falou por último.</p>
        </div>
      )}

      {config.trigger_type === "before_appointment" && (
        <div className="space-y-2">
          <Label className="text-xs">Minutos antes do compromisso</Label>
          <Input
            type="number"
            min={5}
            value={config.appointment_minutes_before ?? 60}
            onChange={(e) => updateConfig("appointment_minutes_before", e.target.value)}
            className="h-9 text-sm"
          />
          <p className="text-[10px] text-muted-foreground">
            Usa os compromissos da Agenda com telefone preenchido (status agendado ou confirmado).
          </p>
        </div>
      )}

      {(config.trigger_type === "after_appointment" || config.trigger_type === "appointment_no_show") && (
        <div className="space-y-2">
          <Label className="text-xs">Minutos após o fim do compromisso</Label>
          <Input
            type="number"
            min={0}
            value={config.appointment_minutes_after ?? 30}
            onChange={(e) => updateConfig("appointment_minutes_after", e.target.value)}
            className="h-9 text-sm"
          />
          <p className="text-[10px] text-muted-foreground">
            {config.trigger_type === "appointment_no_show"
              ? "Dispara para compromissos marcados como falta."
              : "Ideal para pedir feedback ou enviar a proposta logo após a reunião."}
          </p>
        </div>
      )}

      {config.trigger_type === "stage_entered" && (
        <div className="space-y-2">
          <Label className="text-xs">Etapa do CRM</Label>
          <Select value={config.stage_id || ""} onValueChange={(v) => updateConfig("stage_id", v)}>
            <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar etapa..." /></SelectTrigger>
            <SelectContent>
              {triggerStages.map((s: any) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[10px] text-muted-foreground">O fluxo inicia quando o lead passa a ficar nessa coluna do Kanban.</p>
        </div>
      )}

      {config.trigger_type === "score_reached" && (
        <div className="space-y-2">
          <Label className="text-xs">Score mínimo</Label>
          <Input
            type="number"
            min={0}
            value={config.score_min ?? 700}
            onChange={(e) => updateConfig("score_min", e.target.value)}
            className="h-9 text-sm"
          />
          <p className="text-[10px] text-muted-foreground">Dispara quando o lead alcança esse score de interesse.</p>
        </div>
      )}

      {SCHEDULED_TRIGGER_TYPES.includes(config.trigger_type) && (
        <div className="space-y-2">
          <Label className="text-xs">Repetir para o mesmo contato após (horas)</Label>
          <Input
            type="number"
            min={0}
            value={config.retrigger_hours ?? 168}
            onChange={(e) => updateConfig("retrigger_hours", e.target.value)}
            className="h-9 text-sm"
          />
          <p className="text-[10px] text-muted-foreground">Use 0 para nunca repetir com o mesmo contato.</p>
        </div>
      )}

      {/* Keyword config */}
      {config.trigger_type === "keyword" && (
        <div className="space-y-2">
          <Label className="text-xs">Palavras-chave (separadas por vírgula)</Label>
          <Input
            value={config.keywords || ""}
            onChange={(e) => updateConfig("keywords", e.target.value)}
            placeholder="preço, comprar, orçamento, quero"
            className="h-9 text-sm"
          />
          <div className="p-2.5 rounded-lg bg-muted/30 border border-border/30 space-y-1">
            <p className="text-[10px] font-medium text-foreground">Como funciona a busca parcial:</p>
            <p className="text-[10px] text-muted-foreground">Se a palavra-chave for <span className="font-mono bg-muted px-1 rounded">preço</span>, a busca encontra em qualquer posição da mensagem:</p>
            <div className="space-y-0.5 text-[9px] text-muted-foreground">
              <p>✅ "qual o <strong>preço</strong>?" — contém a palavra</p>
              <p>✅ "me passa o <strong>PREÇO</strong> por favor" — maiúsculas</p>
              <p>✅ "quero saber o <strong>preco</strong>" — sem acento</p>
            </div>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <Switch
              checked={config.exact_match || false}
              onCheckedChange={(v) => updateConfig("exact_match", v)}
            />
            <Label className="text-[11px] text-muted-foreground">Correspondência exata (mensagem deve ser apenas a palavra-chave)</Label>
          </div>
        </div>
      )}

      {/* Campaign reply config */}
      {config.trigger_type === "campaign_reply" && (
        <div className="space-y-2">
          <Label className="text-xs">Campanha {isMeta ? "(API Oficial)" : "(API Outbound)"}</Label>
          <Select
            value={config.campaign_id || "any"}
            onValueChange={(v) => {
              updateConfig("campaign_id", v === "any" ? "" : v);
              const camp = campaigns.find((c: any) => c.id === v);
              updateConfig("campaign_filter", camp?.name || "");
            }}
          >
            <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Qualquer campanha" /></SelectTrigger>
            <SelectContent className="bg-popover text-popover-foreground">
              <SelectItem value="any">Qualquer campanha</SelectItem>
              {campaigns.map((c: any) => (
                <SelectItem key={c.id} value={c.id}>
                  <div className="flex items-center gap-2">
                    <span className="truncate">{c.name}</span>
                    <Badge variant="secondary" className="text-[8px] h-4">{c.status}</Badge>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[10px] text-muted-foreground">
            O sistema identifica automaticamente se algum lead respondeu à campanha selecionada e entra no fluxo.
          </p>
        </div>
      )}

      {/* First message config */}
      {config.trigger_type === "first_message" && (
        <div className="space-y-2">
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/30">
            <Info size={14} className="text-muted-foreground shrink-0 mt-0.5" />
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              O fluxo será acionado apenas na <span className="font-semibold text-foreground">primeira mensagem</span> que o lead enviar para este número. Mensagens subsequentes não reativam o fluxo.
            </p>
          </div>
        </div>
      )}

      {/* Filtro de público — vale para qualquer gatilho */}
      {!!config.trigger_type && (
        <EntryAudienceFilter
          value={config.audience || {}}
          onChange={(next) => updateConfig("audience", next)}
        />
      )}
    </div>
  );
}

import openaiIcon from "@/assets/logos/openai-icon.png";
import geminiIcon from "@/assets/logos/gemini-icon.png";
import deepseekIcon from "@/assets/logos/deepseek-icon.png";
import { Eye, EyeOff, Save, Pencil } from "lucide-react";

const AI_PROVIDERS = [
  { value: "openai", label: "OpenAI", icon: openaiIcon },
  { value: "gemini", label: "Google Gemini", icon: geminiIcon },
  { value: "deepseek", label: "DeepSeek", icon: deepseekIcon },
];

const AI_MODELS: Record<string, { value: string; label: string }[]> = {
  openai: [
    { value: "gpt-4o-mini", label: "GPT-4o Mini (rápido e barato)" },
    { value: "gpt-4o", label: "GPT-4o (avançado)" },
    { value: "gpt-4-turbo", label: "GPT-4 Turbo" },
    { value: "gpt-3.5-turbo", label: "GPT-3.5 Turbo (econômico)" },
  ],
  gemini: [
    { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash (rápido)" },
    { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro (avançado)" },
    { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
    { value: "gemini-1.5-flash", label: "Gemini 1.5 Flash (econômico)" },
    { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro" },
  ],
  deepseek: [
    { value: "deepseek-chat", label: "DeepSeek Chat (V3)" },
    { value: "deepseek-reasoner", label: "DeepSeek Reasoner (R1)" },
  ],
};

const PROVIDER_DOCS: Record<string, { url: string; steps: string[] }> = {
  openai: {
    url: "https://platform.openai.com/api-keys",
    steps: [
      "Acesse platform.openai.com e faça login",
      "Vá em API Keys no menu lateral",
      'Clique em "Create new secret key"',
      "Copie a chave gerada (começa com sk-...)",
      "Cole aqui e salve",
    ],
  },
  gemini: {
    url: "https://aistudio.google.com/app/apikey",
    steps: [
      "Acesse aistudio.google.com",
      "Faça login com sua conta Google",
      'Clique em "Get API Key" no menu',
      "Crie uma nova chave ou copie uma existente",
      "Cole aqui e salve",
    ],
  },
  deepseek: {
    url: "https://platform.deepseek.com/api_keys",
    steps: [
      "Acesse platform.deepseek.com",
      "Crie uma conta ou faça login",
      "Vá em API Keys",
      'Clique em "Create new API key"',
      "Copie a chave e cole aqui",
    ],
  },
};

function ActionNodeConfig({ config, updateConfig, renderInfoBanner }: {
  config: any; updateConfig: (k: string, v: any) => void; renderInfoBanner: (t: string) => JSX.Element;
}) {
  const { user } = useAuth();
  const { data: stages = [] } = useQuery({
    queryKey: ["pipeline-stages-action", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("pipeline_stages").select("id, name, color, position").eq("user_id", user!.id).order("position");
      return data || [];
    },
    enabled: !!user,
  });

  const { data: availableTags = [] } = useQuery({
    queryKey: ["crm-tags-action", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("crm_tags").select("name").eq("user_id", user!.id).order("name");
      return data?.map((t) => t.name) || [];
    },
    enabled: !!user,
  });

  const defaultStatusLabels = [
    "Nunca contatado",
    "Mensagem enviada",
    "Respondeu",
    "Em conversa",
    "Sem resposta",
    "Bloqueado/Inválido",
  ];

  const allTagOptions = [
    ...defaultStatusLabels.map((label) => ({ label, group: "padrão" })),
    ...availableTags.map((name) => ({ label: name, group: "personalizada" })),
  ];

  const actions: any[] = config.actions || [];

  const addAction = () => {
    updateConfig("actions", [...actions, { type: "", id: `act_${Date.now()}` }]);
  };

  const updateAction = (index: number, key: string, value: any) => {
    const updated = [...actions];
    updated[index] = { ...updated[index], [key]: value };
    updateConfig("actions", updated);
  };

  const removeAction = (index: number) => {
    updateConfig("actions", actions.filter((_: any, i: number) => i !== index));
  };

  const actionTypes = [
    { value: "add_tag", label: "Adicionar tag" },
    { value: "remove_tag", label: "Remover tag" },
    { value: "move_pipeline", label: "Mover no Kanban (CRM)" },
    { value: "send_to_crm", label: "Criar/atualizar lead no CRM" },
    { value: "webhook", label: "Disparar Webhook (URL)" },
  ];

  return (
    <div className="space-y-4">
      {renderInfoBanner("Execute uma ou mais ações no CRM: tags, mover no Kanban, criar/atualizar lead.")}

      {actions.map((action: any, idx: number) => (
        <div key={action.id || idx} className="space-y-3 p-3 rounded-lg border border-border/50 bg-muted/20">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium">Ação {idx + 1}</Label>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeAction(idx)}>
              <X size={12} />
            </Button>
          </div>

          <Select value={action.type || ""} onValueChange={(v) => updateAction(idx, "type", v)}>
            <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar tipo..." /></SelectTrigger>
            <SelectContent>
              {actionTypes.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {(action.type === "add_tag" || action.type === "remove_tag") && (
            <div className="space-y-1">
              <Label className="text-[10px]">Selecionar tag</Label>
              <Select value={action.tag_value || ""} onValueChange={(v) => updateAction(idx, "tag_value", v)}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar tag..." /></SelectTrigger>
                <SelectContent>
                  <div className="px-2 py-1">
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Padrão</span>
                  </div>
                  {defaultStatusLabels.map((label) => (
                    <SelectItem key={`default-${label}`} value={label}>{label}</SelectItem>
                  ))}
                  {availableTags.length > 0 && (
                    <>
                      <div className="px-2 py-1 mt-1 border-t border-border">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Personalizadas</span>
                      </div>
                      {availableTags.map((name) => (
                        <SelectItem key={`custom-${name}`} value={name}>{name}</SelectItem>
                      ))}
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>
          )}

          {action.type === "move_pipeline" && (
            <div className="space-y-1">
              <Label className="text-[10px]">Coluna do Kanban</Label>
              <Select value={action.pipeline_stage_id || ""} onValueChange={(v) => updateAction(idx, "pipeline_stage_id", v)}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar coluna..." /></SelectTrigger>
                <SelectContent>
                  {stages.map((s: any) => (
                    <SelectItem key={s.id} value={s.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                        {s.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {action.type === "send_to_crm" && (
            <div className="space-y-3">
              <p className="text-[10px] text-muted-foreground">Configure os dados para criar ou atualizar o lead no CRM.</p>
              <div className="space-y-1">
                <Label className="text-[10px]">Nome do lead (variável)</Label>
                <Input
                  value={action.crm_name || ""}
                  onChange={(e) => updateAction(idx, "crm_name", e.target.value)}
                  placeholder="{nome} ou nome fixo"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px]">Coluna do CRM</Label>
                <Select value={action.crm_stage_id || ""} onValueChange={(v) => updateAction(idx, "crm_stage_id", v)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar coluna..." /></SelectTrigger>
                  <SelectContent>
                    {stages.map((s: any) => (
                      <SelectItem key={s.id} value={s.id}>
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                          {s.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-[10px]">Valor em negociação (opcional)</Label>
                <Input
                  value={action.crm_value || ""}
                  onChange={(e) => updateAction(idx, "crm_value", e.target.value)}
                  placeholder="{valor} ou 1500"
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}
          {action.type === "webhook" && (
            <div className="space-y-3">
              <p className="text-[10px] text-muted-foreground">Faz um POST para a URL informada com o telefone e ID do lead.</p>
              <div className="space-y-1">
                <Label className="text-[10px]">URL do webhook</Label>
                <Input
                  value={action.url || ""}
                  onChange={(e) => updateAction(idx, "url", e.target.value)}
                  placeholder="https://api.exemplo.com/webhook"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px]">Método HTTP</Label>
                <Select value={action.method || "POST"} onValueChange={(v) => updateAction(idx, "method", v)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["POST", "PUT", "PATCH", "GET"].map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>
      ))}

      <Button variant="outline" size="sm" className="w-full h-8 text-xs" onClick={addAction}>
        <Plus size={12} className="mr-1" /> Adicionar ação
      </Button>
    </div>
  );
}

function HandoffNodeConfig({ config, updateConfig, renderInfoBanner, renderApiIndicator }: {
  config: any; updateConfig: (k: string, v: any) => void; renderInfoBanner: (t: string) => JSX.Element; renderApiIndicator: () => JSX.Element | null;
}) {
  const { user } = useAuth();
  const { members } = useAccountMembers();
  const { availabilities } = useAccountAvailabilities();
  const { data: stages = [] } = useQuery({
    queryKey: ["pipeline-stages-handoff", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("pipeline_stages").select("id, name, color, position").eq("user_id", user!.id).order("position");
      return data || [];
    },
    enabled: !!user,
  });
  const { data: otherFlows = [] } = useQuery({
    queryKey: ["wa-flows-handoff-redirect", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("wa_automation_flows").select("id, name").eq("user_id", user!.id).order("created_at", { ascending: false });
      return data || [];
    },
    enabled: !!user,
  });

  const distributionType = config.distribution_type || "specific";
  const memberIds: string[] = config.member_ids || [];
  const noAgentsActions: string[] = config.no_agents_actions || ["send_message"];
  const ccEmails: string[] = config.cc_emails || [];
  const notifyManagerIds: string[] = config.notify_manager_ids || [];

  const availabilityMap = Object.fromEntries(availabilities.map((a) => [a.user_id, a]));
  const isOnline = (uid: string) => availabilityMap[uid]?.status === "online";

  const toggleMember = (uid: string) => {
    const set = new Set(memberIds);
    if (set.has(uid)) set.delete(uid); else set.add(uid);
    updateConfig("member_ids", Array.from(set));
  };

  const toggleAction = (action: string) => {
    const set = new Set(noAgentsActions);
    if (set.has(action)) set.delete(action); else set.add(action);
    updateConfig("no_agents_actions", Array.from(set));
  };

  const toggleManager = (uid: string) => {
    const set = new Set(notifyManagerIds);
    if (set.has(uid)) set.delete(uid); else set.add(uid);
    updateConfig("notify_manager_ids", Array.from(set));
  };

  return (
    <div className="space-y-4">
      {renderApiIndicator()}
      {renderInfoBanner("Transfere a conversa para um colaborador respeitando disponibilidade e fila justa de distribuição.")}

      {/* Tipo de distribuição */}
      <div className="space-y-2">
        <Label className="text-xs font-medium">Tipo de distribuição</Label>
        <Select value={distributionType} onValueChange={(v) => updateConfig("distribution_type", v)}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="specific">Colaborador específico</SelectItem>
            <SelectItem value="round_robin">Distribuição automática (fila justa)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Colaborador específico */}
      {distributionType === "specific" && (
        <div className="space-y-2">
          <Label className="text-xs font-medium">Colaborador</Label>
          <Select value={config.specific_member_id || ""} onValueChange={(v) => updateConfig("specific_member_id", v)}>
            <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar colaborador..." /></SelectTrigger>
            <SelectContent>
              {members.map((m) => (
                <SelectItem key={m.user_id} value={m.user_id}>
                  <span className="flex items-center gap-2">
                    <span className={`inline-block h-2 w-2 rounded-full ${isOnline(m.user_id) ? "bg-emerald-500" : "bg-muted-foreground"}`} />
                    {m.name || m.email}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Equipe round-robin */}
      {distributionType === "round_robin" && (
        <div className="space-y-2 p-3 rounded-lg border border-border/50 bg-muted/20">
          <Label className="text-xs font-medium">Equipe participante</Label>
          <p className="text-[10px] text-muted-foreground">Os leads serão distribuídos de forma equilibrada entre os colaboradores selecionados que estiverem disponíveis.</p>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {members.length === 0 && <p className="text-xs text-muted-foreground py-2">Nenhum colaborador cadastrado.</p>}
            {members.map((m) => {
              const checked = memberIds.includes(m.user_id);
              const online = isOnline(m.user_id);
              return (
                <button
                  key={m.user_id}
                  type="button"
                  onClick={() => toggleMember(m.user_id)}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs border transition-colors",
                    checked ? "bg-primary/10 border-primary/40" : "border-border/50 hover:bg-muted/50"
                  )}
                >
                  <span className={`h-3 w-3 rounded-sm border ${checked ? "bg-primary border-primary" : "border-border"}`} />
                  <span className={`inline-block h-2 w-2 rounded-full ${online ? "bg-emerald-500" : "bg-muted-foreground"}`} />
                  <span className="flex-1 text-left truncate">{m.name || m.email}</span>
                  <span className="text-[9px] text-muted-foreground">{availabilityMap[m.user_id] ? STATUS_LABEL[availabilityMap[m.user_id].status] : "—"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mensagens */}
      <div className="space-y-2">
        <Label className="text-xs font-medium">Mensagem antes da transferência</Label>
        <Textarea
          value={config.pre_message || config.handoff_message || ""}
          onChange={(e) => updateConfig("pre_message", e.target.value)}
          placeholder="Um momento, vou te conectar com um especialista..."
          className="text-sm min-h-[60px]"
        />
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-medium">Mensagem após a transferência (opcional)</Label>
        <Textarea
          value={config.post_message || ""}
          onChange={(e) => updateConfig("post_message", e.target.value)}
          placeholder="Pronto! {responsavel} já está com você."
          className="text-sm min-h-[50px]"
        />
        <p className="text-[10px] text-muted-foreground">Variáveis: {"{responsavel}"}, {"{nome}"}.</p>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-medium">Tempo máximo de espera (minutos)</Label>
        <Input
          type="number"
          min={0}
          value={config.max_wait_minutes ?? 30}
          onChange={(e) => updateConfig("max_wait_minutes", Number(e.target.value))}
          className="h-9 text-sm"
        />
        <p className="text-[10px] text-muted-foreground">Tempo na fila antes de executar contingência. 0 = sem limite.</p>
      </div>

      {/* Move CRM */}
      <div className="space-y-2">
        <Label className="text-xs font-medium">Mover lead no Kanban (CRM)</Label>
        <Select value={config.crm_stage_id || ""} onValueChange={(v) => updateConfig("crm_stage_id", v)}>
          <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar coluna..." /></SelectTrigger>
          <SelectContent>
            {stages.map((s: any) => (
              <SelectItem key={s.id} value={s.id}>
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                  {s.name}
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Contingência */}
      <div className="space-y-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/5">
        <div>
          <Label className="text-xs font-semibold text-amber-600">Quando ninguém estiver disponível</Label>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            Selecione uma ou mais ações de contingência. Executadas na ordem da lista.
          </p>
        </div>

        <div className="space-y-1.5">
          {[
            { id: "send_message", label: "Enviar mensagem personalizada ao lead" },
            { id: "keep_in_queue", label: "Manter conversa em fila" },
            { id: "auto_reassign_when_online", label: "Reencaminhar automaticamente quando alguém ficar online" },
            { id: "redirect_flow", label: "Direcionar para outro fluxo" },
            { id: "end", label: "Encerrar atendimento" },
            { id: "create_crm_task", label: "Criar tarefa no CRM" },
            { id: "notify_managers", label: "Notificar gestores" },
          ].map((a) => {
            const checked = noAgentsActions.includes(a.id);
            return (
              <label key={a.id} className={cn("flex items-center gap-2 px-2 py-1.5 rounded-md text-xs border cursor-pointer", checked ? "bg-primary/10 border-primary/40" : "border-border/50 hover:bg-muted/50")}>
                <input type="checkbox" checked={checked} onChange={() => toggleAction(a.id)} className="h-3.5 w-3.5" />
                <span>{a.label}</span>
              </label>
            );
          })}
        </div>

        {noAgentsActions.includes("send_message") && (
          <div className="space-y-1">
            <Label className="text-[10px]">Mensagem ao lead</Label>
            <Textarea
              value={config.no_agents_message || ""}
              onChange={(e) => updateConfig("no_agents_message", e.target.value)}
              placeholder="Nossa equipe está fora do expediente. Assim que voltarmos, retornamos seu contato."
              className="text-xs min-h-[60px]"
            />
          </div>
        )}

        {noAgentsActions.includes("redirect_flow") && (
          <div className="space-y-1">
            <Label className="text-[10px]">Fluxo de destino</Label>
            <Select value={config.redirect_flow_id || ""} onValueChange={(v) => updateConfig("redirect_flow_id", v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Selecionar fluxo..." /></SelectTrigger>
              <SelectContent>
                {otherFlows.map((f: any) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}

        {noAgentsActions.includes("notify_managers") && (
          <div className="space-y-1">
            <Label className="text-[10px]">Gestores a notificar</Label>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {members.filter((m) => m.role === "owner" || m.role === "admin").map((m) => {
                const checked = notifyManagerIds.includes(m.user_id);
                return (
                  <label key={m.user_id} className="flex items-center gap-2 px-2 py-1 text-[10px]">
                    <input type="checkbox" checked={checked} onChange={() => toggleManager(m.user_id)} />
                    {m.name || m.email}
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Notify team por email (legado) */}
      <div className="space-y-3 p-3 rounded-lg border border-border/50 bg-muted/20">
        <div className="flex items-center gap-2">
          <Switch checked={config.notify_team || false} onCheckedChange={(v) => updateConfig("notify_team", v)} />
          <Label className="text-xs font-medium">Notificar equipe por email (adicional)</Label>
        </div>
        {config.notify_team && (
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-[10px]">Título do email</Label>
              <Input value={config.email_subject || ""} onChange={(e) => updateConfig("email_subject", e.target.value)} placeholder="Lead {nome} aguardando atendimento" className="h-8 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">Conteúdo do email</Label>
              <Textarea value={config.email_body || ""} onChange={(e) => updateConfig("email_body", e.target.value)} placeholder="O lead {nome} ({telefone}) foi transferido." className="text-xs min-h-[60px]" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">Emails em cópia</Label>
              {ccEmails.map((email: string, idx: number) => (
                <div key={idx} className="flex items-center gap-1">
                  <Input value={email} onChange={(e) => { const u = [...ccEmails]; u[idx] = e.target.value; updateConfig("cc_emails", u); }} placeholder="email@empresa.com" className="h-7 text-[10px] flex-1" />
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => updateConfig("cc_emails", ccEmails.filter((_: any, i: number) => i !== idx))}><X size={10} /></Button>
                </div>
              ))}
              <Button variant="ghost" size="sm" className="h-6 text-[10px] w-full" onClick={() => updateConfig("cc_emails", [...ccEmails, ""])}>
                <Plus size={10} className="mr-1" /> Adicionar email
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2 p-3 rounded-lg border border-border/50 bg-muted/20">
        <div className="flex items-center gap-2">
          <Switch checked={config.stop_automation !== false} onCheckedChange={(v) => updateConfig("stop_automation", v)} />
          <Label className="text-xs font-medium">Encerrar automação neste lead</Label>
        </div>
        <p className="text-[10px] text-muted-foreground">Se desligado, o fluxo prossegue para o próximo card após a transferência.</p>
      </div>
    </div>
  );
}


function EndNodeConfig({ config, updateConfig, renderInfoBanner, renderApiIndicator }: {
  config: any; updateConfig: (k: string, v: any) => void; renderInfoBanner: (t: string) => JSX.Element; renderApiIndicator: () => JSX.Element | null;
}) {
  const { user } = useAuth();
  const { data: stages = [] } = useQuery({
    queryKey: ["pipeline-stages-end", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("pipeline_stages").select("id, name, color, position").eq("user_id", user!.id).order("position");
      return data || [];
    },
    enabled: !!user,
  });

  return (
    <div className="space-y-4">
      {renderApiIndicator()}
      {renderInfoBanner("Encerra o fluxo para este lead. Ao entrar no fluxo o lead recebe a tag 'Em atendimento'. Ao encerrar, pode receber 'Atendido'.")}

      <div className="space-y-2">
        <Label className="text-xs">Mensagem de encerramento (opcional)</Label>
        <Textarea
          value={config.end_message || ""}
          onChange={(e) => updateConfig("end_message", e.target.value)}
          placeholder="Obrigado pelo contato! Até a próxima."
          className="text-sm min-h-[60px]"
        />
      </div>

      <div className="space-y-3 p-3 rounded-lg border border-border/50 bg-muted/20">
        <div className="flex items-center gap-2">
          <Switch checked={config.mark_completed || false} onCheckedChange={(v) => updateConfig("mark_completed", v)} />
          <Label className="text-xs font-medium">Marcar como "Atendido" no CRM</Label>
        </div>
        <p className="text-[10px] text-muted-foreground">Adiciona a tag "Atendido" ao lead no CRM ao encerrar o fluxo.</p>
      </div>

      {/* Move no CRM */}
      <div className="space-y-2">
        <Label className="text-xs font-medium">Mover lead no Kanban (CRM)</Label>
        <Select value={config.crm_stage_id || ""} onValueChange={(v) => updateConfig("crm_stage_id", v)}>
          <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar coluna (opcional)..." /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Não mover</SelectItem>
            {stages.map((s: any) => (
              <SelectItem key={s.id} value={s.id}>
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                  {s.name}
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function AgentLogicSection({ config, updateConfig }: { config: any; updateConfig: (k: string, v: any) => void }) {
  const [open, setOpen] = useState(false);
  const loopBehavior = config.loop_behavior || "until_collected";
  const maxAttempts = config.max_attempts ?? 3;

  const hasObjective = !!config.agent_objective?.trim();
  const hasCriteria = !!config.advance_criteria?.trim();

  return (
    <div className="p-3 rounded-lg border border-border/50 bg-muted/20">
      <button onClick={() => setOpen(!open)} className="flex items-center justify-between w-full">
        <Label className="text-xs font-bold flex items-center gap-1.5 cursor-pointer">
          <ListOrdered size={14} className="text-muted-foreground" /> Lógica & Objetivo
        </Label>
        <div className="flex items-center gap-2">
          {(hasObjective || hasCriteria) ? (
            <span className="text-[9px] text-emerald-500 font-medium">
              {hasObjective ? "Objetivo definido" : ""}{hasObjective && hasCriteria ? " · " : ""}{hasCriteria ? "Critério definido" : ""}
            </span>
          ) : (
            <span className="text-[9px] text-muted-foreground font-medium">Configurar</span>
          )}
          <ChevronDown size={14} className={cn("text-muted-foreground transition-transform", open && "rotate-180")} />
        </div>
      </button>

      {open && (
        <div className="space-y-4 mt-3">
          {/* Objetivo */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium flex items-center gap-1.5"><Target size={12} className="text-muted-foreground" /> Objetivo do agente</Label>
            <Textarea
              value={config.agent_objective || ""}
              onChange={(e) => updateConfig("agent_objective", e.target.value)}
              placeholder="Ex: Qualificar o lead, descobrir se tem interesse no plano premium e agendar uma demonstração."
              className="text-xs min-h-[60px]"
            />
            <p className="text-[10px] text-muted-foreground">O que esse agente precisa alcançar nessa etapa? Esse objetivo é injetado no prompt.</p>
          </div>

          {/* Critério para avançar */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium flex items-center gap-1.5"><ArrowRight size={12} className="text-muted-foreground" /> Quando avançar para o próximo card</Label>
            <Textarea
              value={config.advance_criteria || ""}
              onChange={(e) => updateConfig("advance_criteria", e.target.value)}
              placeholder="Ex: Avance quando o lead confirmar interesse e disser o melhor horário para conversar."
              className="text-xs min-h-[50px]"
            />
            <p className="text-[10px] text-muted-foreground">Descreva o critério que o agente deve seguir para encerrar a conversa e seguir o fluxo.</p>
          </div>

          {/* Tom de voz */}
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium flex items-center gap-1.5"><Bot size={12} className="text-muted-foreground" /> Tom de voz do agente</Label>
            <Select value={config.agent_tone || "neutral"} onValueChange={(v) => updateConfig("agent_tone", v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="direct">Direto · objetivo, frases curtas</SelectItem>
                <SelectItem value="neutral">Neutro · profissional e equilibrado</SelectItem>
                <SelectItem value="human">Humano · caloroso e conversacional</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[10px] text-muted-foreground">Controla como o agente escreve as respostas neste bloco.</p>
          </div>

          {/* Comportamento de loop */}
          <div className="space-y-1.5">

            <Label className="text-[11px] font-medium flex items-center gap-1.5"><Repeat size={12} className="text-muted-foreground" /> Comportamento na conversa</Label>
            <Select value={loopBehavior} onValueChange={(v) => updateConfig("loop_behavior", v)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="until_collected">Insistir até atingir o objetivo</SelectItem>
                <SelectItem value="max_attempts">Tentar até X vezes e avançar</SelectItem>
                <SelectItem value="single_reply">Responder uma vez e avançar</SelectItem>
                <SelectItem value="free_chat">Conversar livremente (avanço manual pelo critério)</SelectItem>
              </SelectContent>
            </Select>
            {loopBehavior === "max_attempts" && (
              <div className="flex items-center gap-2 pt-1">
                <Label className="text-[10px] text-muted-foreground">Máx. tentativas:</Label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={maxAttempts}
                  onChange={(e) => updateConfig("max_attempts", parseInt(e.target.value) || 1)}
                  className="h-7 w-16 text-xs"
                />
              </div>
            )}
            <p className="text-[10px] text-muted-foreground">Define se o agente repete perguntas até atingir o objetivo, ou se avança mesmo sem resposta. Para coletar dados estruturados, use o bloco "Coletar dados" no fluxo.</p>
          </div>
        </div>
      )}
    </div>
  );
}


function AIAgentConfig({ config, updateConfig, renderInfoBanner, renderApiIndicator }: {

  config: any;
  updateConfig: (k: string, v: any) => void;
  renderInfoBanner: (t: string) => JSX.Element;
  renderApiIndicator: () => JSX.Element | null;
}) {
  const { user } = useAuth();
  const [showApiKey, setShowApiKey] = useState(false);
  const [newApiKey, setNewApiKey] = useState("");
  const [newCredName, setNewCredName] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [showContextInfo, setShowContextInfo] = useState(false);
  const [creatingCred, setCreatingCred] = useState(false);
  const [showCredSection, setShowCredSection] = useState(false);
  const [showAgentSection, setShowAgentSection] = useState(false);
  const [creatingAgent, setCreatingAgent] = useState(false);
  const [editingAgent, setEditingAgent] = useState<any>(null);
  const [agentForm, setAgentForm] = useState<any>({});
  const [savingAgent, setSavingAgent] = useState(false);

  const { data: credentials = [], refetch: refetchCreds } = useQuery({
    queryKey: ["ai-credentials-all", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("user_ai_credentials" as any)
        .select("id, provider, is_active, created_at, name")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const { data: savedAgents = [], refetch: refetchAgents } = useQuery({
    queryKey: ["ai-agents-saved", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("user_ai_agents" as any)
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const selectedCredId = config.credential_id || "";
  const selectedAgentId = config.saved_agent_id || "";
  const selectedCred = credentials.find((c: any) => c.id === selectedCredId);

  const handleSaveKey = async () => {
    if (!newApiKey.trim() || !user || !newCredName.trim()) return;
    setSavingKey(true);
    try {
      const providerForCred = config.new_cred_provider || "openai";
      const { error } = await supabase
        .from("user_ai_credentials" as any)
        .insert({
          user_id: user.id,
          provider: providerForCred,
          api_key: newApiKey.trim(),
          name: newCredName.trim(),
          is_active: true,
        } as any);
      if (error) throw error;
      toast.success("Credencial salva com segurança!");
      setNewApiKey("");
      setNewCredName("");
      setCreatingCred(false);
      refetchCreds();
    } catch (err: any) {
      console.error(err);
      toast.error("Erro ao salvar credencial");
    } finally {
      setSavingKey(false);
    }
  };

  const handleDeleteCred = async (credId: string) => {
    try {
      await supabase.from("user_ai_credentials" as any).delete().eq("id", credId);
      if (config.credential_id === credId) updateConfig("credential_id", "");
      toast.success("Credencial removida");
      refetchCreds();
    } catch { toast.error("Erro ao remover"); }
  };

  const handleSaveAgent = async () => {
    if (!agentForm.name?.trim() || !user) return;
    setSavingAgent(true);
    try {
      const payload = {
        user_id: user.id,
        name: agentForm.name,
        ai_provider: agentForm.ai_provider || "openai",
        ai_model: agentForm.ai_model || "gpt-4o-mini",
        system_prompt: agentForm.system_prompt || "",
        ai_routes: agentForm.ai_routes || "",
        ai_output_type: agentForm.ai_output_type || "message_and_route",
        max_chars: agentForm.max_chars || 500,
        credential_id: agentForm.credential_id || null,
        updated_at: new Date().toISOString(),
      };
      if (editingAgent) {
        await supabase.from("user_ai_agents" as any).update(payload as any).eq("id", editingAgent.id);
        toast.success("Agente atualizado!");
      } else {
        await supabase.from("user_ai_agents" as any).insert(payload as any);
        toast.success("Agente criado!");
      }
      setCreatingAgent(false);
      setEditingAgent(null);
      setAgentForm({});
      refetchAgents();
    } catch (err) {
      console.error(err);
      toast.error("Erro ao salvar agente");
    } finally {
      setSavingAgent(false);
    }
  };

  const handleSelectAgent = (agentId: string) => {
    const agent = savedAgents.find((a: any) => a.id === agentId);
    if (!agent) return;
    updateConfig("saved_agent_id", agent.id);
    updateConfig("ai_provider", agent.ai_provider);
    updateConfig("ai_model", agent.ai_model);
    updateConfig("system_prompt", agent.system_prompt);
    updateConfig("ai_routes", agent.ai_routes);
    updateConfig("ai_output_type", agent.ai_output_type);
    updateConfig("max_chars", agent.max_chars);
    updateConfig("credential_id", agent.credential_id);
  };

  const handleEditAgent = (agent: any) => {
    setAgentForm({
      name: agent.name,
      ai_provider: agent.ai_provider,
      ai_model: agent.ai_model,
      system_prompt: agent.system_prompt,
      ai_routes: agent.ai_routes,
      ai_output_type: agent.ai_output_type,
      max_chars: agent.max_chars,
      credential_id: agent.credential_id,
    });
    setEditingAgent(agent);
    setCreatingAgent(true);
  };

  const handleDeleteAgent = async (agentId: string) => {
    try {
      await supabase.from("user_ai_agents" as any).delete().eq("id", agentId);
      if (config.saved_agent_id === agentId) updateConfig("saved_agent_id", "");
      toast.success("Agente removido");
      refetchAgents();
    } catch { toast.error("Erro ao remover"); }
  };

  const agentFormModels = AI_MODELS[agentForm.ai_provider || "openai"] || [];

  return (
    <div className="space-y-4">

      {/* CREDENTIALS SECTION - collapsible */}
      <div className="p-3 rounded-lg border border-border/50 bg-muted/20">
        <button onClick={() => setShowCredSection(!showCredSection)} className="flex items-center justify-between w-full">
          <Label className="text-xs font-bold flex items-center gap-1.5 cursor-pointer">
            <KeyRound size={14} className="text-muted-foreground" /> Credenciais de IA
          </Label>
          <div className="flex items-center gap-2">
            {selectedCred ? (
              <span className="text-[9px] text-emerald-500 font-medium">{selectedCred.name}</span>
            ) : (
              <span className="text-[9px] text-muted-foreground font-medium">Selecionar</span>
            )}
            <ChevronDown size={14} className={cn("text-muted-foreground transition-transform", showCredSection && "rotate-180")} />
          </div>
        </button>

        {showCredSection && (
          <div className="space-y-3 mt-3">
            <div className="flex justify-end">
              <button onClick={() => setShowDocs(!showDocs)} className="text-[10px] text-primary hover:underline flex items-center gap-1">
                <ExternalLink size={10} /> Como obter?
              </button>
            </div>

            {showDocs && (
              <div className="space-y-2">
                {AI_PROVIDERS.map(p => {
                  const docs = PROVIDER_DOCS[p.value];
                  return (
                    <div key={p.value} className="p-2.5 rounded-lg bg-primary/5 border border-primary/20 space-y-1.5">
                      <p className="text-[11px] font-semibold text-primary flex items-center gap-1.5">
                        <img src={p.icon} alt={p.label} className="w-4 h-4 rounded-sm" /> {p.label}
                      </p>
                      <ol className="text-[10px] text-muted-foreground space-y-0.5 list-decimal list-inside">
                        {docs.steps.map((s, i) => <li key={i}>{s}</li>)}
                      </ol>
                      <a href={docs.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline font-medium">
                        <ExternalLink size={10} /> Abrir painel
                      </a>
                    </div>
                  );
                })}
              </div>
            )}

            {credentials.length > 0 && !creatingCred && (
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Credenciais salvas</Label>
                {credentials.map((cred: any) => {
                  const prov = AI_PROVIDERS.find(p => p.value === cred.provider);
                  const isSelected = selectedCredId === cred.id;
                  return (
                    <div key={cred.id} onClick={() => updateConfig("credential_id", cred.id)} className={cn("flex items-center justify-between p-2 rounded-lg border cursor-pointer transition-colors", isSelected ? "border-emerald-500/40 bg-emerald-500/5" : "border-border/40 bg-card hover:border-border")}>
                      <div className="flex items-center gap-2">
                        {prov && <img src={prov.icon} alt={prov.label} className="w-5 h-5 rounded-sm" />}
                        <div>
                          <p className="text-[11px] font-medium text-foreground">{cred.name || prov?.label}</p>
                          <p className="text-[9px] text-muted-foreground">{prov?.label}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {isSelected && <CheckCircle2 size={12} className="text-emerald-500" />}
                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); handleDeleteCred(cred.id); }}>
                          <Trash2 size={12} />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {creatingCred ? (
              <div className="space-y-2">
                <Label className="text-[11px] font-medium">Nova credencial</Label>
                <Input value={newCredName} onChange={(e) => setNewCredName(e.target.value)} placeholder="Nome da credencial (ex: Minha OpenAI)" className="h-8 text-xs" />
                <div className="grid grid-cols-3 gap-1.5">
                  {AI_PROVIDERS.map((p) => (
                    <button key={p.value} onClick={() => updateConfig("new_cred_provider", p.value)} className={cn("p-1.5 rounded-lg border text-center transition-colors", (config.new_cred_provider || "openai") === p.value ? "border-primary/40 bg-primary/10" : "border-border/40 bg-card hover:border-border")}>
                      <img src={p.icon} alt={p.label} className="w-5 h-5 mx-auto rounded-sm" />
                      <p className="text-[9px] font-medium text-foreground mt-0.5">{p.label}</p>
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input type={showApiKey ? "text" : "password"} value={newApiKey} onChange={(e) => setNewApiKey(e.target.value)} placeholder="Cole sua API Key aqui..." className="h-8 text-xs flex-1" />
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setShowApiKey(!showApiKey)}>
                    {showApiKey ? <EyeOff size={14} className="text-muted-foreground" /> : <Eye size={14} className="text-muted-foreground" />}
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Button onClick={handleSaveKey} disabled={!newApiKey.trim() || !newCredName.trim() || savingKey} className="flex-1 h-8 text-xs">
                    {savingKey ? <Loader2 size={12} className="animate-spin mr-1" /> : <Save size={12} className="mr-1" />}
                    Salvar
                  </Button>
                  <Button variant="ghost" onClick={() => { setCreatingCred(false); setNewApiKey(""); setNewCredName(""); }} className="h-8 text-xs">Cancelar</Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" size="sm" className="w-full h-8 text-xs" onClick={() => { setCreatingCred(true); updateConfig("new_cred_provider", "openai"); }}>
                <Plus size={12} className="mr-1" /> Adicionar credencial
              </Button>
            )}
          </div>
        )}
      </div>

      {/* AGENTS SECTION - collapsible */}
      <div className="p-3 rounded-lg border border-border/50 bg-muted/20">
        <button onClick={() => setShowAgentSection(!showAgentSection)} className="flex items-center justify-between w-full">
          <Label className="text-xs font-bold flex items-center gap-1.5 cursor-pointer">
            <BotMessageSquare size={14} className="text-muted-foreground" /> Agente de IA
          </Label>
          <div className="flex items-center gap-2">
            {selectedAgentId && savedAgents.find((a: any) => a.id === selectedAgentId) ? (
              <span className="text-[9px] text-emerald-500 font-medium">{savedAgents.find((a: any) => a.id === selectedAgentId)?.name}</span>
            ) : (
              <span className="text-[9px] text-muted-foreground font-medium">Selecionar</span>
            )}
            <ChevronDown size={14} className={cn("text-muted-foreground transition-transform", showAgentSection && "rotate-180")} />
          </div>
        </button>

        {showAgentSection && (
          <div className="space-y-3 mt-3">
            {!creatingAgent && (
              <>
                {savedAgents.length > 0 ? (
                  <div className="space-y-1.5">
                    <Label className="text-[11px] text-muted-foreground">Selecionar agente salvo</Label>
                    {savedAgents.map((agent: any) => {
                      const prov = AI_PROVIDERS.find(p => p.value === agent.ai_provider);
                      const isSelected = selectedAgentId === agent.id;
                      return (
                        <div key={agent.id} onClick={() => handleSelectAgent(agent.id)} className={cn("flex items-center justify-between p-2 rounded-lg border cursor-pointer transition-colors", isSelected ? "border-emerald-500/40 bg-emerald-500/5" : "border-border/40 bg-card hover:border-border")}>
                          <div className="flex items-center gap-2">
                            {prov && <img src={prov.icon} alt={prov.label} className="w-5 h-5 rounded-sm" />}
                            <div>
                              <p className="text-[11px] font-medium text-foreground">{agent.name}</p>
                              <p className="text-[9px] text-muted-foreground">{agent.ai_model} · {agent.max_chars}c</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            {isSelected && <CheckCircle2 size={12} className="text-emerald-500" />}
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={(e) => { e.stopPropagation(); handleEditAgent(agent); }}>
                              <Pencil size={12} className="text-muted-foreground" />
                            </Button>
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); handleDeleteAgent(agent.id); }}>
                              <Trash2 size={12} />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/30">
                    <Info size={14} className="text-muted-foreground shrink-0 mt-0.5" />
                    <p className="text-[10px] text-muted-foreground">Nenhum agente criado. Crie um agente com prompt, modelo e direcionamentos para reutilizar em diferentes blocos.</p>
                  </div>
                )}

                <Button variant="outline" size="sm" className="w-full h-8 text-xs" onClick={() => { setCreatingAgent(true); setEditingAgent(null); setAgentForm({ ai_provider: "openai", ai_model: "gpt-4o-mini", ai_output_type: "message_and_route", max_chars: 500 }); }}>
                  <Plus size={12} className="mr-1" /> Criar novo agente
                </Button>
              </>
            )}

            {creatingAgent && (
              <div className="space-y-3">
                <Label className="text-[11px] font-semibold">{editingAgent ? "Editar agente" : "Novo agente"}</Label>
                <Input value={agentForm.name || ""} onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })} placeholder="Nome do agente (ex: Vendedor IA)" className="h-8 text-xs" />

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Credencial vinculada</Label>
                  <Select value={agentForm.credential_id || ""} onValueChange={(v) => {
                    const cred = credentials.find((c: any) => c.id === v);
                    if (cred) {
                      const models = AI_MODELS[cred.provider] || [];
                      setAgentForm((prev: any) => ({ ...prev, credential_id: v, ai_provider: cred.provider, ai_model: models[0]?.value || "" }));
                    }
                  }}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Selecionar credencial" /></SelectTrigger>
                    <SelectContent>
                      {credentials.map((c: any) => {
                        const prov = AI_PROVIDERS.find(p => p.value === c.provider);
                        return <SelectItem key={c.id} value={c.id}>{c.name || prov?.label} ({prov?.label})</SelectItem>;
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {agentForm.credential_id && (
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Modelo de IA</Label>
                    <Select value={agentForm.ai_model || agentFormModels[0]?.value || ""} onValueChange={(v) => setAgentForm({ ...agentForm, ai_model: v })}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>{agentFormModels.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">O que a IA deve retornar?</Label>
                  <Select value={agentForm.ai_output_type || "message_and_route"} onValueChange={(v) => setAgentForm({ ...agentForm, ai_output_type: v })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="message_only">Apenas responder ao lead</SelectItem>
                      <SelectItem value="route_only">Apenas direcionar (sem resposta)</SelectItem>
                      <SelectItem value="message_and_route">Responder e direcionar</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Prompt completo (instrução para a IA)</Label>
                  <Textarea value={agentForm.system_prompt || ""} onChange={(e) => setAgentForm({ ...agentForm, system_prompt: e.target.value })} placeholder={"Você é um assistente de vendas...\n\nRegras:\n- Seja cordial e objetivo\n- Classifique como: INTERESSADO, INDECISO ou NÃO_INTERESSADO"} className="text-xs min-h-[120px]" />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Direcionamentos possíveis (um por linha)</Label>
                  <Textarea value={agentForm.ai_routes || ""} onChange={(e) => setAgentForm({ ...agentForm, ai_routes: e.target.value })} placeholder={"INTERESSADO\nINDECISO\nNÃO_INTERESSADO"} className="text-xs min-h-[60px] font-mono" />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Máx. caracteres por resposta</Label>
                  <Select value={String(agentForm.max_chars || 500)} onValueChange={(v) => setAgentForm({ ...agentForm, max_chars: parseInt(v) })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="100">100 caracteres</SelectItem>
                      <SelectItem value="200">200 caracteres</SelectItem>
                      <SelectItem value="300">300 caracteres</SelectItem>
                      <SelectItem value="400">400 caracteres</SelectItem>
                      <SelectItem value="500">500 caracteres</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-2">
                  <Button onClick={handleSaveAgent} disabled={!agentForm.name?.trim() || savingAgent} className="flex-1 h-8 text-xs">
                    {savingAgent ? <Loader2 size={12} className="animate-spin mr-1" /> : <Save size={12} className="mr-1" />}
                    {editingAgent ? "Salvar alterações" : "Criar agente"}
                  </Button>
                  <Button variant="ghost" onClick={() => { setCreatingAgent(false); setEditingAgent(null); setAgentForm({}); }} className="h-8 text-xs">Cancelar</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* LÓGICA E OBJETIVO - per-block */}
      <AgentLogicSection config={config} updateConfig={updateConfig} />

      {/* Per-block context */}
      <div className="space-y-2">
        <Label className="text-xs font-medium">Contexto extra deste bloco (opcional)</Label>
        <Textarea value={config.ai_context || ""} onChange={(e) => updateConfig("ai_context", e.target.value)} placeholder="Informações específicas para este ponto do fluxo..." className="text-sm min-h-[60px]" />
        <p className="text-[10px] text-muted-foreground">Contexto adicional enviado junto com o prompt do agente apenas neste bloco.</p>
      </div>


      {/* Memory toggle */}
      <div className="p-3 rounded-lg border border-border/50 bg-muted/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={14} className={config.memory_enabled === false ? "text-muted-foreground" : "text-emerald-500"} />
            <Label className="text-xs font-medium">Memória de conversa</Label>
          </div>
          <Switch checked={config.memory_enabled !== false} onCheckedChange={(v) => updateConfig("memory_enabled", v)} />
        </div>
        <p className="text-[10px] text-muted-foreground mt-1">A IA recebe o histórico da conversa para manter contexto.</p>
      </div>

      {/* Context info - discreet */}
      <div className="p-3 rounded-lg border border-border/50 bg-muted/20">
        <button onClick={() => setShowContextInfo(!showContextInfo)} className="flex items-center justify-between w-full">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={14} className="text-emerald-500" />
            <span className="text-xs font-medium text-foreground">Mensagem anterior do lead</span>
          </div>
          <ChevronDown size={14} className={cn("text-muted-foreground transition-transform", showContextInfo && "rotate-180")} />
        </button>
        {showContextInfo && (
          <p className="text-[10px] text-muted-foreground mt-2">A IA recebe automaticamente a última mensagem enviada pelo lead na conexão. Isso permite que o agente analise e responda com base no que o lead disse, considerando também o histórico anterior.</p>
        )}
      </div>
    </div>
  );
}

function RatingNodeConfig({ config, updateConfig, renderInfoBanner }: { config: any; updateConfig: (k: string, v: any) => void; renderInfoBanner: (t: string) => JSX.Element }) {
  const type = config.type || "buttons";
  const numeric = config.numeric || { min: 0, max: 10 };
  const stars = config.stars || { max: 5 };
  const options: any[] = config.options || [];

  const updateNumeric = (patch: any) => updateConfig("numeric", { ...numeric, ...patch });
  const updateStars = (patch: any) => updateConfig("stars", { ...stars, ...patch });
  const updateOption = (i: number, patch: any) => {
    const next = options.map((o, idx) => (idx === i ? { ...o, ...patch } : o));
    updateConfig("options", next);
  };
  const addOption = () => {
    const limit = type === "buttons" ? 3 : 10;
    if (options.length >= limit) {
      toast.error(type === "buttons" ? "Máximo 3 opções para botões" : "Máximo 10 opções para menu");
      return;
    }
    updateConfig("options", [...options, { label: `Opção ${options.length + 1}`, value: String(options.length + 1) }]);
  };
  const removeOption = (i: number) => updateConfig("options", options.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-4">
      {renderInfoBanner("Colete avaliações, notas e feedbacks dos seus clientes. A resposta (e a sugestão, se ativada) é salva e aparece nos resultados do fluxo.")}

      <div className="space-y-2">
        <Label className="text-xs font-medium">Nome da avaliação</Label>
        <Input value={config.name || ""} onChange={(e) => updateConfig("name", e.target.value)} placeholder="Pesquisa de Satisfação" className="h-9 text-sm" />
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-medium">Mensagem ao cliente</Label>
        <Textarea value={config.message || ""} onChange={(e) => updateConfig("message", e.target.value)} placeholder="Como você avalia nosso atendimento?" className="text-sm min-h-[70px]" />
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-medium">Tipo de avaliação</Label>
        <Select value={type} onValueChange={(v) => updateConfig("type", v)}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="buttons">Botões (até 3 opções)</SelectItem>
            <SelectItem value="menu">Menu (até 10 opções)</SelectItem>
            <SelectItem value="numeric">Numérica (NPS)</SelectItem>
            <SelectItem value="stars">Estrelas</SelectItem>
            <SelectItem value="free">Texto livre</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {(type === "buttons" || type === "menu") && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium">Opções</Label>
            <Button variant="outline" size="sm" className="h-7 text-[10px] gap-1" onClick={addOption}><Plus size={11} /> Adicionar</Button>
          </div>
          <div className="space-y-2">
            {options.map((opt, i) => (
              <div key={i} className="p-2 rounded-lg border border-border/50 bg-muted/10">
                <div className="flex items-center gap-1.5">
                  <Input value={opt.label || ""} onChange={(e) => updateOption(i, { label: e.target.value })} placeholder="Rótulo (ex: Excelente)" className="h-8 text-xs flex-1" />
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive/70" onClick={() => removeOption(i)}><Trash2 size={11} /></Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {type === "numeric" && (
        <div className="space-y-2 p-3 rounded-lg border border-border/50 bg-muted/10">
          <Label className="text-xs font-medium">Faixa de notas</Label>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-[10px] text-muted-foreground">Nota mínima</Label>
              <Input type="number" value={numeric.min} onChange={(e) => updateNumeric({ min: parseInt(e.target.value) || 0 })} className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-[10px] text-muted-foreground">Nota máxima</Label>
              <Input type="number" value={numeric.max} onChange={(e) => updateNumeric({ max: parseInt(e.target.value) || 10 })} className="h-8 text-xs" />
            </div>
          </div>
        </div>
      )}

      {type === "stars" && (
        <div className="space-y-2 p-3 rounded-lg border border-border/50 bg-muted/10">
          <Label className="text-xs font-medium">Quantidade máxima de estrelas</Label>
          <Select value={String(stars.max || 5)} onValueChange={(v) => updateStars({ max: parseInt(v) })}>
            <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="3">3 estrelas</SelectItem>
              <SelectItem value="5">5 estrelas</SelectItem>
              <SelectItem value="10">10 estrelas</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="p-3 rounded-lg border border-border/50 bg-muted/20 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-xs font-medium">Solicitar sugestão de melhoria</Label>
            <p className="text-[10px] text-muted-foreground">Após a avaliação, pede uma sugestão por texto livre.</p>
          </div>
          <Switch checked={!!config.ask_suggestion} onCheckedChange={(v) => updateConfig("ask_suggestion", v)} />
        </div>
        {config.ask_suggestion && (
          <div className="space-y-2">
            <div>
              <Label className="text-[10px] text-muted-foreground">Pergunta de sugestão</Label>
              <Textarea value={config.suggestion_prompt || ""} onChange={(e) => updateConfig("suggestion_prompt", e.target.value)} placeholder="Tem alguma sugestão para melhorarmos? (ou responda 'pular')" className="text-xs min-h-[50px]" />
            </div>
            <div>
              <Label className="text-[10px] text-muted-foreground">Mensagem de agradecimento</Label>
              <Input value={config.suggestion_thanks || ""} onChange={(e) => updateConfig("suggestion_thanks", e.target.value)} placeholder="Obrigado pelo seu feedback!" className="h-8 text-xs" />
            </div>
          </div>
        )}
      </div>

      <div className="p-3 rounded-lg border border-border/50 bg-muted/10">
        <p className="text-[10px] text-muted-foreground">A avaliação e a sugestão são salvas automaticamente nos resultados do fluxo.</p>
      </div>
    </div>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  node: Node;
  onUpdate: (nodeId: string, config: any, label?: string) => void;
  onDelete: (nodeId: string) => void;
  entryApiType?: string;
  entryConfig?: any;
  allNodes?: Node[];
  allEdges?: Edge[];
}

function FlowButtonPicker({
  value,
  onChange,
  allNodes,
  allEdges,
  currentNodeId,
}: {
  value: string;
  onChange: (v: string) => void;
  allNodes?: Node[];
  allEdges?: Edge[];
  currentNodeId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  // Compute upstream ancestor node ids of the current node (BFS over reversed edges)
  const ancestorIds = (() => {
    if (!currentNodeId || !allEdges?.length) return null;
    const parents = new Map<string, string[]>();
    for (const e of allEdges) {
      const arr = parents.get(e.target) || [];
      arr.push(e.source);
      parents.set(e.target, arr);
    }
    const visited = new Set<string>();
    const stack = [currentNodeId];
    while (stack.length) {
      const id = stack.pop()!;
      for (const p of parents.get(id) || []) {
        if (!visited.has(p)) {
          visited.add(p);
          stack.push(p);
        }
      }
    }
    return visited;
  })();

  const options = (() => {
    const out: { id: string; title: string; source: string; kind: "button" | "list" }[] = [];
    for (const n of allNodes || []) {
      if (n.type !== "buttons") continue;
      if (ancestorIds && !ancestorIds.has(n.id)) continue; // only nodes before current
      const cfg = (n.data as any)?.config || {};
      const label = String((n.data as any)?.label || n.id);
      if ((cfg.interaction_type || "reply_buttons") === "reply_buttons") {
        for (const b of cfg.buttons || []) {
          const text = String(b?.text || b?.title || b?.label || b?.id || "").trim();
          if (!text && !b?.id) continue;
          out.push({ id: b.id || text, title: text || String(b.id), source: label, kind: "button" });
        }
      } else if (cfg.interaction_type === "list") {
        for (const it of cfg.list_items || []) {
          const text = String(it?.text || it?.title || it?.label || it?.id || "").trim();
          if (!text && !it?.id) continue;
          out.push({ id: it.id || text, title: text || String(it.id), source: label, kind: "list" });
        }
      }
    }
    return out;
  })();


  const filtered = options.filter(
    (o) =>
      !search ||
      o.title.toLowerCase().includes(search.toLowerCase()) ||
      o.source.toLowerCase().includes(search.toLowerCase())
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const selected = options.find((o) => o.id === value || o.title === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-full h-9 justify-between text-sm font-normal bg-background">
          <span className="truncate flex items-center gap-2 min-w-0">
            {selected ? (
              <>
                {selected.kind === "list"
                  ? <List size={14} className="shrink-0 text-muted-foreground" />
                  : <MousePointerClick size={14} className="shrink-0 text-primary" />}
                <span className="font-medium truncate text-foreground">{selected.title}</span>
              </>
            ) : (
              <>
                <MousePointerClick size={14} className="shrink-0 text-muted-foreground" />
                <span className="text-muted-foreground">{value || "Selecionar botão do fluxo..."}</span>
              </>
            )}
          </span>
          <ChevronDown size={14} className="opacity-60 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-1.5 bg-popover border-border" align="start">
        <Input
          autoFocus
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
          placeholder="Buscar botão..."
          className="h-8 text-xs mb-1.5 bg-background"
        />
        {options.length === 0 ? (
          <div className="text-xs text-muted-foreground px-2 py-6 text-center">
            Nenhum botão criado no fluxo ainda.<br/>
            <span className="text-[10px]">Adicione um bloco "Botões" antes deste.</span>
          </div>
        ) : (
          <>
            <ScrollArea className="h-[260px] pr-1">
              <div className="space-y-0.5">
                {pageItems.map((o, i) => {
                  const isSelected = selected?.id === o.id;
                  return (
                    <button
                      key={`${o.id}-${i}`}
                      type="button"
                      onClick={() => {
                        onChange(o.id);
                        setOpen(false);
                      }}
                      className={cn(
                        "w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors border",
                        isSelected
                          ? "bg-primary/10 border-primary/30 text-foreground"
                          : "border-transparent text-foreground hover:bg-muted hover:border-border/50"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {o.kind === "list"
                          ? <List size={14} className="shrink-0 text-muted-foreground" />
                          : <MousePointerClick size={14} className="shrink-0 text-primary" />}
                        <span className="font-medium truncate flex-1 text-foreground">{o.title}</span>
                        {isSelected && <Check size={12} className="shrink-0 text-primary" />}
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate pl-6 mt-0.5">
                        {o.kind === "list" ? "Item de lista" : "Botão"} de "{o.source}"
                      </div>
                    </button>
                  );
                })}
                {pageItems.length === 0 && (
                  <div className="text-xs text-muted-foreground px-2 py-6 text-center">Sem resultados.</div>
                )}
              </div>
            </ScrollArea>

            <div className="flex items-center justify-between pt-2 mt-1 border-t">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-[11px]"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Anterior
              </Button>
              <span className="text-[10px] text-muted-foreground">
                {safePage + 1} / {totalPages}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-[11px]"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              >
                Próxima
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function WANodeConfigDrawer({ open, onOpenChange, node, onUpdate, onDelete, entryApiType = "evolution", entryConfig = {}, allNodes, allEdges }: Props) {
  const { user } = useAuth();
  const { agents: sdrAgents, loading: sdrLoading } = useSDRAgents();
  const sdrConnectionId = entryConfig.waba_connection_id || String(entryConfig.whatsapp_number_id || "").replace(/^(meta|evolution|evo):/, "");
  const [config, setConfig] = useState<any>({});
  const [label, setLabel] = useState("");

  // IMPORTANTE: dependência apenas em [node.id] (não em [node]).
  // O objeto `node` recebe uma nova referência a cada render do canvas
  // (drag, seleção, refetch, re-render do AuthContext em TOKEN_REFRESHED, etc.).
  // Se dependêssemos de `node`, qualquer re-render do app sobrescreveria o que
  // o usuário está digitando no drawer (prompt do agente, mensagens, etc.)
  // e ele perderia tudo. Só resetamos o formulário quando trocar de bloco.
  useEffect(() => {
    setConfig((node.data as any).config || {});
    setLabel(String((node.data as any).label || ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id]);

  const handleSave = async () => {
    if (node.type === "sdr" && !sdrAgents.some((agent) => agent.id === config.sdr_agent_id && agent.status === "active" && agent.whatsapp_number_ids.includes(sdrConnectionId))) {
      toast.error("Selecione um SDR ativo vinculado ao número da entrada");
      return;
    }
    // Validate A/B test sum
    if (node.type === "ab_test") {
      const total = (config.variants || []).reduce((s: number, v: any) => s + (parseFloat(v.weight) || 0), 0);
      if (Math.abs(total - 100) >= 0.1) {
        toast.error("A soma dos pesos deve ser 100%");
        return;
      }
    }
    // Validate handoff
    if (node.type === "handoff") {
      const msg = (config.pre_message || config.handoff_message || "").trim();
      if (!msg) {
        toast.error("Configure a mensagem antes da transferência");
        return;
      }
      const dist = config.distribution_type || "specific";
      if (dist === "specific" && !config.specific_member_id) {
        toast.error("Selecione o colaborador responsável");
        return;
      }
      if (dist === "round_robin" && (!config.member_ids || config.member_ids.length === 0)) {
        toast.error("Selecione ao menos um colaborador na equipe");
        return;
      }
      if (config.notify_team && !config.email_subject?.trim()) {
        toast.error("Preencha o título do email de notificação");
        return;
      }
    }

    // Google Sheets: clear sheet and set headers on save (only once per spreadsheet+tab combo)
    if (node.type === "google_sheets" && config.spreadsheet_id && config.google_connected) {
      const columns = config.columns || [];
      const sheetName = config.sheet_name || "Dados";
      const formatKey = `${config.spreadsheet_id}::${sheetName}`;
      const alreadyFormatted = config.sheet_formatted_id === formatKey;

      if (columns.length > 0 && !alreadyFormatted) {
        try {
          toast.loading("Formatando planilha...", { id: "sheets-format" });
          const headers = columns.map((c: any) => c.label || "");
          const res = await invokeGoogle<{ sheet_name?: string }>("google-sheets-action", {
            user_id: user?.id,
            google_account_id: config.google_account_id,
            spreadsheet_id: config.spreadsheet_id,
            sheet_name: sheetName,
            action: "clear_and_set_headers",
            data: [headers],
          });
          if (res?.sheet_name) config.sheet_name = res.sheet_name;
          // Mark as formatted so it won't clear again for this combo
          config.sheet_formatted_id = `${config.spreadsheet_id}::${config.sheet_name || sheetName}`;
          toast.success("Planilha formatada com sucesso!", { id: "sheets-format" });
        } catch (err: any) {
          toast.error(`Erro ao formatar planilha: ${err?.message || "tente novamente"}`, { id: "sheets-format" });
          console.error(err);
          return;
        }
      }
    }

    onUpdate(node.id, config, label);
    onOpenChange(false);
  };

  const updateConfig = (key: string, value: any) => {
    setConfig((prev: any) => ({
      ...prev,
      [key]: typeof value === "function" ? value(prev?.[key]) : value,
    }));
  };

  const updateConfigPatch = (patch: Record<string, any>) => {
    setConfig((prev: any) => ({ ...prev, ...patch }));
  };

  const getNextInteractiveId = (items: any[], prefix: "btn" | "item") => {
    const highestIndex = items.reduce((max: number, item: any) => {
      const rawId = typeof item === "string" ? "" : String(item?.id || "");
      const match = rawId.match(new RegExp(`^${prefix}[_-](\\d+)$`));
      return match ? Math.max(max, Number(match[1])) : max;
    }, -1);

    return `${prefix}_${highestIndex + 1}`;
  };

  const renderInfoBanner = (text: string) => (
    <div className="flex gap-2 items-start p-2.5 rounded-lg bg-muted/60 border border-border/40">
      <Info size={13} className="text-muted-foreground shrink-0 mt-0.5" />
      <p className="text-[11px] text-muted-foreground leading-relaxed">{text}</p>
    </div>
  );

  const isMeta = entryApiType === "meta";
  const isEvolution = entryApiType === "evolution";
  const noEntryConfigured = !entryConfig.whatsapp_number_id;

  const renderApiIndicator = () => {
    return null;
  };

  return (
    <>
      {/* Backdrop - click to close, no blur */}
      {open && (
        <div
          className="absolute inset-0 z-40"
          onClick={() => onOpenChange(false)}
        />
      )}
      <div
        className={cn(
          "absolute top-0 left-0 z-50 h-full w-full max-w-[440px] bg-card border-r border-border flex flex-col transition-all duration-300 ease-out",
          open ? "translate-x-0 shadow-2xl" : "-translate-x-full pointer-events-none"
        )}
        style={!open ? { boxShadow: 'none' } : undefined}
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-5 py-3 border-b border-border shrink-0">
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <Input
              value={label}
              onChange={(e) => {
                if (e.target.value.length <= 30) setLabel(e.target.value);
              }}
              maxLength={30}
              className="h-8 text-base font-semibold border-transparent bg-transparent px-1 hover:border-border focus:border-border transition-colors peer flex-1 min-w-0"
              placeholder="Nome do bloco"
            />
            <span className="text-[10px] text-muted-foreground/40 shrink-0 opacity-0 peer-focus:opacity-100 transition-opacity">{label.length}/30</span>
          </div>
          <Button variant="ghost" size="icon" aria-label="Fechar edição"
            onClick={() => onOpenChange(false)}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-muted transition-colors shrink-0 z-10"
          >
            <X size={16} className="text-muted-foreground" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 pr-3 space-y-5 scrollbar-thin">

          {/* ===== ENTRY NODE ===== */}
          {node.type === "entry" && (
            <EntryNodeConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} />
          )}

          {/* ===== INSTAGRAM: ENTRADA ===== */}
          {node.type === "instagram_entry" && (
            <IGEntryConfig config={config} updateConfig={updateConfigPatch} />
          )}

          {/* ===== INSTAGRAM: ENVIAR DIRECT ===== */}
          {node.type === "ig_send_dm" && (
            <div className="space-y-4">
              {renderInfoBanner("Mensagem enviada no direct do Instagram. Texto, imagem, vídeo e áudio são suportados; documentos viram link.")}
              <MessageContentBuilder config={config} updateConfig={updateConfig} />
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-3">
                <div className="pr-3">
                  <p className="text-xs font-medium text-foreground">Aguardar resposta</p>
                  <p className="text-[11px] text-muted-foreground">Pausa o fluxo até o contato responder no direct</p>
                </div>
                <Switch
                  checked={config.after_send === "wait"}
                  onCheckedChange={(v) => updateConfig("after_send", v ? "wait" : "continue")}
                />
              </div>
            </div>
          )}

          {/* ===== INSTAGRAM: RESPONDER COMENTÁRIO ===== */}
          {node.type === "ig_reply_comment" && (
            <IGReplyCommentConfig config={config} updateConfig={updateConfigPatch} />
          )}

          {/* ===== MESSAGE NODE ===== */}
          {node.type === "message" && (
            <div className="space-y-4">
              {renderApiIndicator()}
              {renderInfoBanner("Configure o conteúdo da mensagem: texto, imagem, áudio, vídeo ou documento.")}
              <MessageContentBuilder config={config} updateConfig={updateConfig} />
              <OutOfWindowTemplateSection config={config} updateConfig={updateConfig} entryConfig={entryConfig} />
            </div>
          )}

          {/* ===== BUTTONS NODE ===== */}
          {node.type === "buttons" && (
            <div className="space-y-4">
              {isEvolution && (
                <div className="p-4 rounded-lg bg-emerald-500/5 border border-emerald-500/30 space-y-2">
                  <div className="flex items-center gap-2">
                    <Info size={16} className="text-emerald-600" />
                    <p className="text-sm font-semibold text-emerald-600">Opções numeradas</p>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    No Número de Atendimento não existem botões nativos. As opções abaixo são enviadas
                    numeradas dentro da mensagem e o cliente responde com o número (ou o texto) da opção.
                    Se a resposta não for reconhecida, o fluxo avisa e pergunta novamente.
                  </p>
                </div>
              )}
              {true && (
                <>
                  {renderApiIndicator()}
                  {!isEvolution && renderInfoBanner("Botões interativos da WhatsApp API. Até 3 botões de resposta rápida ou 1 lista com até 10 opções.")}

                  <div className="space-y-2">
                    <Label className="text-xs font-medium">Tipo de interação</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { value: "reply_buttons", label: "Botões rápidos", desc: "Até 3 botões" },
                        { value: "list", label: "Menu de seleção", desc: "Até 10 opções" },
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => updateConfig("interaction_type", opt.value)}
                          className={cn(
                            "p-3 rounded-lg border text-left transition-colors",
                            (config.interaction_type || "reply_buttons") === opt.value
                              ? "border-primary/40 bg-primary/10"
                              : "border-border/40 bg-muted/20 hover:border-border"
                          )}
                        >
                          <p className="text-xs font-medium text-foreground">{opt.label}</p>
                          <p className="text-[10px] text-muted-foreground">{opt.desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs">Mensagem do corpo</Label>
                    <Textarea
                      value={config.body_text || ""}
                      onChange={(e) => updateConfig("body_text", e.target.value)}
                      placeholder="Escolha uma opção abaixo:"
                      className="text-sm min-h-[60px]"
                    />
                    <p className="text-[10px] text-muted-foreground">Texto enviado antes dos botões. Obrigatório.</p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs">Cabeçalho (opcional)</Label>
                    <Input
                      value={config.header_text || ""}
                      onChange={(e) => updateConfig("header_text", e.target.value)}
                      placeholder="Menu de opções"
                      className="h-9 text-sm"
                    />
                    <p className="text-[10px] text-muted-foreground">Título exibido acima dos botões/menu no WhatsApp. Aparece em destaque.</p>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs">Imagem no topo (opcional)</Label>
                    {config.header_image_url ? (
                      <div className="relative rounded-lg overflow-hidden border border-border/40 bg-muted/20">
                        <img src={config.header_image_url} alt="Cabeçalho" className="w-full max-h-36 object-contain" />
                        <button
                          type="button"
                          onClick={() => updateConfig("header_image_url", "")}
                          className="absolute top-2 right-2 w-6 h-6 rounded-[7px] bg-destructive/90 text-white flex items-center justify-center hover:bg-destructive transition-colors"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center gap-1.5 p-4 rounded-lg border-2 border-dashed border-border/40 bg-muted/10 hover:border-border cursor-pointer transition-colors">
                        <Upload size={14} className="text-muted-foreground" />
                        <span className="text-[10px] text-muted-foreground">Enviar imagem (máx 5MB)</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file || !user) return;
                            if (file.size > 5 * 1024 * 1024) { toast.error("Máximo 5MB"); return; }
                            const ext = file.name.split(".").pop() || "jpg";
                            const path = `${user.id}/buttons-header/${Date.now()}-${crypto.randomUUID()}.${ext}`;
                            const { error } = await supabase.storage.from("wa-flow-media").upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
                            if (error) { toast.error("Erro ao enviar"); return; }
                            const { data: u } = supabase.storage.from("wa-flow-media").getPublicUrl(path);
                            updateConfig("header_image_url", u.publicUrl);
                            if (e.target) e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                    <p className="text-[10px] text-muted-foreground">Disponível somente na API Oficial (Meta). Substitui o título de texto quando ativada.</p>
                  </div>





              {/* Reply buttons */}
              {(config.interaction_type || "reply_buttons") === "reply_buttons" && (
                <div className="space-y-2">
                  <Label className="text-xs font-medium">Botões (máx. 3)</Label>
                  <div className="space-y-2">
                    {(config.buttons || []).map((btn: any, i: number) => (
                      <div key={i} className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-[7px] bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary shrink-0">{i + 1}</div>
                        <Input
                          value={typeof btn === "string" ? btn : btn.title || ""}
                          onChange={(e) => {
                            const updated = [...(config.buttons || [])];
                              const currentButton = updated[i];
                              updated[i] = {
                                id: typeof currentButton === "string" ? `btn_${i}` : currentButton?.id || `btn_${i}`,
                                title: e.target.value,
                              };
                            updateConfig("buttons", updated);
                          }}
                          placeholder={`Botão ${i + 1}`}
                          className="h-8 text-sm flex-1"
                          maxLength={20}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          onClick={() => {
                            const updated = (config.buttons || []).filter((_: any, j: number) => j !== i);
                            updateConfig("buttons", updated);
                          }}
                        >
                          <X size={14} />
                        </Button>
                      </div>
                    ))}
                    {(config.buttons || []).length < 3 && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-8 text-xs"
                        onClick={() =>
                          updateConfig("buttons", [
                            ...(config.buttons || []),
                            { id: getNextInteractiveId(config.buttons || [], "btn"), title: "" },
                          ])
                        }
                      >
                        <Plus size={12} className="mr-1" /> Adicionar botão
                      </Button>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground">Máx. 20 caracteres por botão. Cada botão gera uma saída no fluxo.</p>
                </div>
              )}

              {/* List */}
              {config.interaction_type === "list" && (
                <div className="space-y-2">
                  <Label className="text-xs font-medium">Texto do botão de menu</Label>
                  <Input
                    value={config.list_button_text || ""}
                    onChange={(e) => updateConfig("list_button_text", e.target.value)}
                    placeholder="Ver opções"
                    className="h-9 text-sm"
                    maxLength={20}
                  />
                  <Label className="text-xs font-medium mt-3">Itens da lista (máx. 10)</Label>
                  <div className="space-y-2">
                    {(config.list_items || []).map((item: any, i: number) => (
                      <div key={i} className="p-2.5 rounded-lg border border-border/50 bg-muted/20 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <Input
                            value={item.title || ""}
                            onChange={(e) => {
                              const updated = [...(config.list_items || [])];
                              updated[i] = {
                                ...updated[i],
                                id: updated[i]?.id || `item_${i}`,
                                title: e.target.value,
                              };
                              updateConfig("list_items", updated);
                            }}
                            placeholder="Título"
                            className="h-7 text-xs flex-1"
                            maxLength={24}
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0"
                            onClick={() => {
                              const updated = (config.list_items || []).filter((_: any, j: number) => j !== i);
                              updateConfig("list_items", updated);
                            }}
                          >
                            <X size={12} />
                          </Button>
                        </div>
                        <Input
                          value={item.description || ""}
                          onChange={(e) => {
                            const updated = [...(config.list_items || [])];
                            updated[i] = { ...updated[i], description: e.target.value };
                            updateConfig("list_items", updated);
                          }}
                          placeholder="Descrição (opcional)"
                          className="h-7 text-xs"
                          maxLength={72}
                        />
                      </div>
                    ))}
                    {(config.list_items || []).length < 10 && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-8 text-xs"
                        onClick={() =>
                          updateConfig("list_items", [
                            ...(config.list_items || []),
                            { id: getNextInteractiveId(config.list_items || [], "item"), title: "", description: "" },
                          ])
                        }
                      >
                        <Plus size={12} className="mr-1" /> Adicionar item
                      </Button>
                    )}
                  </div>
                </div>
              )}
                  <OutOfWindowTemplateSection config={config} updateConfig={updateConfig} entryConfig={entryConfig} />
                </>
              )}
            </div>
          )}

          {/* ===== CONDITION NODE ===== */}
          {node.type === "condition" && (
            <div className="space-y-4">
              {renderInfoBanner("Crie bifurcações no fluxo. Se a condição for verdadeira → Sim. Se falsa → Não.")}
              <div className="space-y-2">
                <Label className="text-xs font-medium">Tipo de condição</Label>
                <Select value={config.condition_type || ""} onValueChange={(v) => updateConfig("condition_type", v)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="button_clicked">Clicou no botão</SelectItem>
                    <SelectItem value="keyword_match">Respondeu com palavra-chave</SelectItem>
                    <SelectItem value="responded">Respondeu qualquer coisa</SelectItem>
                    <SelectItem value="no_response">Não respondeu em X tempo</SelectItem>
                    <SelectItem value="has_tag">Possui tag (CRM)</SelectItem>
                    <SelectItem value="score_above">Score acima de</SelectItem>
                    <SelectItem value="is_customer">É cliente (vendas fechadas)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {config.condition_type === "button_clicked" && (
                <div className="space-y-2">
                  <Label className="text-xs">Botão que foi clicado</Label>
                  <FlowButtonPicker
                    value={config.condition_value || ""}
                    onChange={(v) => updateConfig("condition_value", v)}
                    allNodes={allNodes}
                    allEdges={allEdges}
                    currentNodeId={node.id}
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Lista os botões e itens de lista criados nos nós do fluxo. Use a busca e a paginação para encontrar.
                  </p>
                </div>
              )}
              {config.condition_type === "keyword_match" && (
                <div className="space-y-2">
                  <Label className="text-xs">Palavras-chave (separadas por vírgula)</Label>
                  <Input
                    value={config.condition_value || ""}
                    onChange={(e) => updateConfig("condition_value", e.target.value)}
                    placeholder="sim, quero, comprar"
                    className="h-9 text-sm"
                  />
                  <p className="text-[10px] text-muted-foreground">Busca parcial, sem distinção de maiúsculas/acentos.</p>
                </div>
              )}
              {config.condition_type === "has_tag" && (
                <div className="space-y-2">
                  <Label className="text-xs">Nome da tag no CRM</Label>
                  <Input
                    value={config.condition_value || ""}
                    onChange={(e) => updateConfig("condition_value", e.target.value)}
                    placeholder="qualificado, VIP, etc."
                    className="h-9 text-sm"
                  />
                  <p className="text-[10px] text-muted-foreground">Verifica se o lead possui esta tag no CRM.</p>
                </div>
              )}
              {config.condition_type === "score_above" && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label className="text-xs">Tipo de verificação</Label>
                    <Select value={config.score_check_type || "number"} onValueChange={(v) => updateConfig("score_check_type", v)}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="number">Por número (score mínimo)</SelectItem>
                        <SelectItem value="category">Por categoria</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {(config.score_check_type || "number") === "number" && (
                    <div className="space-y-2">
                      <Label className="text-xs">Score mínimo</Label>
                      <Input
                        type="number"
                        value={config.condition_value || ""}
                        onChange={(e) => updateConfig("condition_value", e.target.value)}
                        placeholder="500"
                        className="h-9 text-sm"
                      />
                    </div>
                  )}
                  {config.score_check_type === "category" && (
                    <div className="space-y-2">
                      <Label className="text-xs">Categoria mínima</Label>
                      <Select value={config.score_category || ""} onValueChange={(v) => updateConfig("score_category", v)}>
                        <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="hot">🔥 Quente</SelectItem>
                          <SelectItem value="warm">🟡 Morno</SelectItem>
                          <SelectItem value="cold">❄️ Frio</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              )}
              {config.condition_type === "is_customer" && (
                <div className="space-y-2">
                  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/30">
                    <Info size={14} className="text-muted-foreground shrink-0 mt-0.5" />
                    <p className="text-[10px] text-muted-foreground leading-relaxed">
                      Verifica se o lead possui <span className="font-semibold text-foreground">vendas fechadas</span> no CRM. Se sim → <span className="text-primary font-semibold">Sim</span>, senão → <span className="text-destructive font-semibold">Não</span>.
                    </p>
                  </div>
                </div>
              )}
              {config.condition_type === "no_response" && (
                <div className="space-y-2">
                  <Label className="text-xs">Timeout (minutos)</Label>
                  <Input
                    type="number"
                    value={config.timeout_minutes || ""}
                    onChange={(e) => updateConfig("timeout_minutes", parseInt(e.target.value) || 0)}
                    placeholder="60"
                    className="h-9 text-sm"
                  />
                  <p className="text-[10px] text-muted-foreground">Se o lead não responder dentro deste tempo, segue pelo caminho "Não".</p>
                </div>
              )}
              <p className="text-[10px] text-muted-foreground">Saída <span className="text-primary font-semibold">Sim</span> = condição verdadeira · <span className="text-destructive font-semibold">Não</span> = falsa</p>
            </div>
          )}

          {/* ===== WAIT NODE ===== */}
          {node.type === "wait" && (
            <div className="space-y-4">
              {renderInfoBanner("Pause o fluxo por um período antes de continuar para o próximo bloco.")}
              <div className="flex gap-3">
                <div className="flex-1 space-y-2">
                  <Label className="text-xs font-medium">Tempo de espera</Label>
                  <Input
                    type="number"
                    value={config.delay_value || ""}
                    onChange={(e) => updateConfig("delay_value", parseInt(e.target.value) || 0)}
                    placeholder="0"
                    className="h-9 text-sm"
                    min={1}
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <Label className="text-xs font-medium">Unidade</Label>
                  <Select value={config.delay_unit || "minutes"} onValueChange={(v) => updateConfig("delay_unit", v)}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="minutes">Minutos</SelectItem>
                      <SelectItem value="hours">Horas</SelectItem>
                      <SelectItem value="days">Dias</SelectItem>
                      <SelectItem value="weeks">Semanas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-3 p-3 rounded-lg border border-border/50 bg-muted/20">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={config.smart !== false}
                    onCheckedChange={(v) => updateConfig("smart", v)}
                  />
                  <Label className="text-xs font-medium">Espera inteligente</Label>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {config.smart !== false
                    ? "Se o lead responder antes do tempo, o fluxo avança imediatamente. Se não responder, segue após o timeout."
                    : "A espera será fixa, independente de o lead responder."}
                </p>
              </div>
              <div className="space-y-3 p-3 rounded-lg border border-border/50 bg-muted/20">
                <div className="flex items-center gap-2">
                  <Switch
                    checked={config.business_hours_only || false}
                    onCheckedChange={(v) => updateConfig("business_hours_only", v)}
                  />
                  <Label className="text-xs font-medium">Apenas horário comercial</Label>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {config.business_hours_only
                    ? "O timer só conta durante o horário comercial. Ex: delay de 2h = 2h úteis (fora do horário o timer pausa)."
                    : "O delay conta normalmente, incluindo fora do horário comercial."}
                </p>
                {config.business_hours_only && (
                  <div className="flex gap-2">
                    <div className="flex-1 space-y-1">
                      <Label className="text-[10px]">Início</Label>
                      <Input
                        type="time"
                        value={config.bh_start || "09:00"}
                        onChange={(e) => updateConfig("bh_start", e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="flex-1 space-y-1">
                      <Label className="text-[10px]">Fim</Label>
                      <Input
                        type="time"
                        value={config.bh_end || "18:00"}
                        onChange={(e) => updateConfig("bh_end", e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===== ACTION NODE ===== */}
          {node.type === "action" && (
            <ActionNodeConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} />
          )}

          {/* ===== HANDOFF NODE ===== */}
          {node.type === "handoff" && (
            <HandoffNodeConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} renderApiIndicator={renderApiIndicator} />
          )}

          {/* ===== END NODE ===== */}
          {node.type === "end" && (
            <EndNodeConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} renderApiIndicator={renderApiIndicator} />
          )}

          {/* ===== AI AGENT NODE ===== */}
          {node.type === "sdr" && (
            <div className="space-y-3">
              <Label>SDR Inteligente</Label>
              <Select value={config.sdr_agent_id || ""} onValueChange={(id) => {
                const agent = sdrAgents.find((item) => item.id === id);
                setConfig((previous: any) => ({ ...previous, sdr_agent_id: id, sdr_name: agent?.name || "" }));
              }}>
                <SelectTrigger disabled={sdrLoading}><SelectValue placeholder="Selecione um SDR" /></SelectTrigger>
                <SelectContent>
                  {sdrAgents.filter((agent) => agent.status === "active" && agent.whatsapp_number_ids.includes(sdrConnectionId)).map((agent) => (
                    <SelectItem key={agent.id} value={agent.id}>{agent.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!sdrLoading && !sdrAgents.some((agent) => agent.status === "active" && agent.whatsapp_number_ids.includes(sdrConnectionId)) && (
                <p className="text-sm text-muted-foreground">Nenhum SDR ativo para o número selecionado.</p>
              )}
            </div>
          )}
          {node.type === "ai_agent" && (
            <>
              <AIAgentConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} renderApiIndicator={renderApiIndicator} />
              <OutOfWindowTemplateSection config={config} updateConfig={updateConfig} entryConfig={entryConfig} />
            </>
          )}

          {/* ===== A/B TEST NODE ===== */}
          {node.type === "ab_test" && (
            <div className="space-y-4">
              {renderInfoBanner("Divide os leads entre variantes e metrifica qual performa melhor. A medição é feita nos blocos conectados após cada variante.")}
              <div className="space-y-2">
                <Label className="text-xs font-medium">Descrição do teste</Label>
                <Textarea
                  value={config.test_description || ""}
                  onChange={(e) => updateConfig("test_description", e.target.value)}
                  placeholder="Teste de abertura: mensagem formal vs informal"
                  className="text-sm min-h-[50px]"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium">Medições ({(config.objectives || [config.objective].filter(Boolean)).length}/4)</Label>
                  {(config.objectives || [config.objective].filter(Boolean)).length < 4 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[10px] gap-1"
                      onClick={() => {
                        const current = config.objectives || (config.objective ? [config.objective] : []);
                        updateConfig("objectives", [...current, ""]);
                      }}
                    >
                      <Plus size={10} /> Adicionar medição
                    </Button>
                  )}
                </div>
                {(config.objectives || (config.objective ? [config.objective] : [""])).map((obj: string, idx: number) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Select value={obj || ""} onValueChange={(v) => {
                      const objs = [...(config.objectives || (config.objective ? [config.objective] : [""]))];
                      objs[idx] = v;
                      updateConfig("objectives", objs);
                      if (idx === 0) updateConfig("objective", v);
                    }}>
                      <SelectTrigger className="h-9 text-sm flex-1"><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="response_rate">Taxa de resposta (TR)</SelectItem>
                        <SelectItem value="click_rate">Taxa de clique (CTR)</SelectItem>
                        <SelectItem value="conversion">Conversão (TC)</SelectItem>
                        <SelectItem value="handoff_rate">Transferência humano (TH)</SelectItem>
                      </SelectContent>
                    </Select>
                    {(config.objectives || []).length > 1 && (
                      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => {
                        const objs = (config.objectives || []).filter((_: any, j: number) => j !== idx);
                        updateConfig("objectives", objs);
                      }}>
                        <X size={12} />
                      </Button>
                    )}
                  </div>
                ))}
                <p className="text-[10px] text-muted-foreground">A medição analisa os blocos conectados após cada variante.</p>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium">Variantes</Label>
                <div className="space-y-2">
                  {(config.variants || []).map((v: any, i: number) => {
                    const isProtected = i < 2;
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-[7px] bg-emerald-500/10 flex items-center justify-center text-[10px] font-bold text-emerald-400 shrink-0">
                          {String.fromCharCode(65 + i)}
                        </div>
                        <Input
                          value={v.name || ""}
                          onChange={(e) => {
                            const updated = [...(config.variants || [])];
                            updated[i] = { ...updated[i], name: e.target.value };
                            updateConfig("variants", updated);
                          }}
                          placeholder={`Variante ${String.fromCharCode(65 + i)}`}
                          className="h-8 text-sm flex-1"
                        />
                        <Input
                          type="number"
                          value={v.weight ?? 0}
                          onChange={(e) => {
                            const updated = [...(config.variants || [])];
                            updated[i] = { ...updated[i], weight: parseFloat(e.target.value) || 0 };
                            updateConfig("variants", updated);
                          }}
                          className="h-8 text-sm w-[72px] text-center"
                          min={0.01}
                          max={100}
                          step={0.01}
                        />
                        <span className="text-[10px] text-muted-foreground">%</span>
                        {!isProtected && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            onClick={() => {
                              const updated = (config.variants || []).filter((_: any, j: number) => j !== i);
                              updateConfig("variants", updated);
                            }}
                          >
                            <X size={14} />
                          </Button>
                        )}
                      </div>
                    );
                  })}
                  {(config.variants || []).length < 5 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full h-8 text-xs"
                      onClick={() => {
                        const current = config.variants || [];
                        const letter = String.fromCharCode(65 + current.length);
                        const equalWeight = parseFloat((100 / (current.length + 1)).toFixed(2));
                        const updated = current.map((v: any) => ({ ...v, weight: equalWeight }));
                        updated.push({ id: `var_${letter.toLowerCase()}`, name: `Variante ${letter}`, weight: parseFloat((100 - equalWeight * current.length).toFixed(2)) });
                        updateConfig("variants", updated);
                      }}
                    >
                      <Plus size={12} className="mr-1" /> Adicionar variante
                    </Button>
                  )}
                </div>
                {(() => {
                  const total = (config.variants || []).reduce((s: number, v: any) => s + (parseFloat(v.weight) || 0), 0);
                  const isValid = Math.abs(total - 100) < 0.1;
                  return (
                    <p className={cn("text-[10px] font-medium", isValid ? "text-primary" : "text-destructive")}>
                      Soma: {total.toFixed(2)}% {isValid ? "✓" : "— deve ser 100%"}
                    </p>
                  );
                })()}
                <p className="text-[10px] text-muted-foreground">Números quebrados são permitidos (ex: 33.33%). A variante A e B não podem ser excluídas.</p>
              </div>
            </div>
          )}

          {/* ===== RANDOM SPLIT NODE ===== */}
          {node.type === "random_split" && (
            <div className="space-y-4">
              {renderInfoBanner("Distribui os leads aleatoriamente entre as saídas configuradas. Ideal para dividir fluxo sem critério específico.")}
              <div className="space-y-2">
                <Label className="text-xs font-medium">Saídas ({(config.outputs || []).length})</Label>
                <div className="space-y-2">
                  {(config.outputs || []).map((o: any, i: number) => (
                    <div key={i} className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-[7px] bg-sky-500/10 flex items-center justify-center text-[10px] font-bold text-sky-400 shrink-0">
                        {i + 1}
                      </div>
                      <Input
                        value={o.name || ""}
                        onChange={(e) => {
                          const updated = [...(config.outputs || [])];
                          updated[i] = { ...updated[i], name: e.target.value };
                          updateConfig("outputs", updated);
                        }}
                        placeholder={`Saída ${i + 1}`}
                        className="h-8 text-sm flex-1"
                      />
                      {(config.outputs || []).length > 2 && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          onClick={() => {
                            const updated = (config.outputs || []).filter((_: any, j: number) => j !== i);
                            updateConfig("outputs", updated);
                          }}
                        >
                          <X size={14} />
                        </Button>
                      )}
                    </div>
                  ))}
                  {(config.outputs || []).length < 5 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full h-8 text-xs"
                      onClick={() => {
                        const current = config.outputs || [];
                        updateConfig("outputs", [
                          ...current,
                          { id: `out_${current.length}`, name: `Saída ${current.length + 1}` },
                        ]);
                      }}
                    >
                      <Plus size={12} className="mr-1" /> Adicionar saída
                    </Button>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground">Cada lead é direcionado aleatoriamente para uma das saídas. Máximo de 5 saídas.</p>
              </div>
            </div>
          )}

          {/* ===== GOOGLE SHEETS NODE ===== */}
          {node.type === "google_sheets" && (
            <GoogleSheetsConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} allNodes={allNodes} />
          )}

          {/* ===== GOOGLE CALENDAR NODE ===== */}
          {node.type === "google_calendar" && (
            <GoogleCalendarConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} allNodes={allNodes} />
          )}

          {/* ===== GMAIL NODE ===== */}
          {node.type === "gmail" && (
            <GmailConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} />
          )}

          {/* ===== DATA COLLECT NODE ===== */}
          {node.type === "data_collect" && (
            <div className="space-y-4">
              {renderApiIndicator()}
              {renderInfoBanner("Envie uma pergunta ao lead e colete a resposta usando IA. O dado extraído é armazenado em uma variável para uso no restante do fluxo.")}

              <div className="space-y-2">
                <Label className="text-xs font-medium">Tipo de dado a coletar</Label>
                <Select value={config.collect_type || ""} onValueChange={(v) => updateConfig("collect_type", v)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="name">Nome</SelectItem>
                    <SelectItem value="email">Email</SelectItem>
                    <SelectItem value="phone">Telefone</SelectItem>
                    <SelectItem value="cpf">CPF</SelectItem>
                    <SelectItem value="address">Endereço</SelectItem>
                    <SelectItem value="custom">Personalizado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {config.collect_type === "custom" && (
                <div className="space-y-2">
                  <Label className="text-xs">Descrição do dado</Label>
                  <Input
                    value={config.custom_description || ""}
                    onChange={(e) => updateConfig("custom_description", e.target.value)}
                    placeholder="Ex: data de nascimento, cidade de interesse..."
                    className="h-9 text-sm"
                  />
                  <p className="text-[10px] text-muted-foreground">Descreva o que a IA deve extrair da resposta do lead.</p>
                </div>
              )}

              {/* AI Explanation - collapsible */}
              <div className="rounded-lg bg-primary/5 border border-primary/20 overflow-hidden">
                <button
                  onClick={() => updateConfig("_ai_info_open", !config._ai_info_open)}
                  className="flex items-center justify-between w-full p-2.5 text-left"
                >
                  <div className="flex items-center gap-2">
                    <Info size={14} className="text-primary shrink-0" />
                    <p className="text-[11px] text-primary font-medium">🤖 Como a IA funciona aqui</p>
                  </div>
                  <ChevronUp size={12} className={cn("text-primary transition-transform", config._ai_info_open ? "rotate-0" : "rotate-180")} />
                </button>
                {config._ai_info_open && (
                  <div className="px-2.5 pb-2.5">
                    <p className="text-[10px] text-muted-foreground leading-relaxed">
                      Com base no <span className="font-semibold text-foreground">tipo de informação</span> selecionado acima, a IA vai analisar a resposta do lead, identificar o dado correspondente e armazená-lo na variável configurada. A IA não responde nada ao lead — apenas extrai a informação silenciosamente.
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <MessageSquare size={14} className="text-muted-foreground" />
                  <Label className="text-xs font-medium">Conteúdo da pergunta</Label>
                </div>
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { value: "text", label: "Mensagem de texto" },
                      { value: "audio", label: "Áudio" },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => updateConfig("question_type", opt.value)}
                        className={cn(
                          "p-2.5 rounded-lg border text-xs font-medium text-center transition-colors",
                          (config.question_type || "text") === opt.value
                            ? "border-teal-500/40 bg-teal-500/10 text-foreground"
                            : "border-border/40 bg-muted/20 text-muted-foreground hover:border-border"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {(config.question_type || "text") === "text" && (
                    <Textarea
                      value={config.question_text || ""}
                      onChange={(e) => updateConfig("question_text", e.target.value)}
                      placeholder="Qual é o seu nome completo?"
                      className="text-sm min-h-[60px]"
                    />
                  )}

                  {config.question_type === "audio" && (
                    <div className="p-3 rounded-lg border border-border/40 bg-muted/20">
                      <p className="text-[10px] text-muted-foreground">Configure o áudio na seção de mídia do construtor de mensagens ao salvar.</p>
                    </div>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Você pode usar variáveis como {"{nome}"}, {"{empresa}"}, {"{telefone}"} e também as criadas por você em outros blocos de coleta.
                </p>
              </div>

              <div className="space-y-3 p-3 rounded-lg border border-border/50 bg-muted/20">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium">Delay inteligente</Label>
                  <Switch
                    checked={config.use_delay || false}
                    onCheckedChange={(v) => updateConfig("use_delay", v)}
                  />
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Aguarda um tempo aleatório entre o mínimo e máximo antes de enviar a pergunta, simulando digitação humana para parecer mais natural.
                </p>
                {config.use_delay && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Mínimo (seg)</Label>
                      <Input
                        type="number"
                        value={config.delay_min || 5}
                        onChange={(e) => updateConfig("delay_min", Math.max(5, parseInt(e.target.value) || 5))}
                        className="h-8 text-xs"
                        min={5}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Máximo (seg)</Label>
                      <Input
                        type="number"
                        value={config.delay_max || 15}
                        onChange={(e) => updateConfig("delay_max", Math.max(5, parseInt(e.target.value) || 15))}
                        className="h-8 text-xs"
                        min={5}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Tentativas de coleta</Label>
                <Select value={String(config.max_retries || 2)} onValueChange={(v) => updateConfig("max_retries", parseInt(v))}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 tentativa</SelectItem>
                    <SelectItem value="2">2 tentativas</SelectItem>
                    <SelectItem value="3">3 tentativas</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">Se a IA não conseguir extrair o dado, reenvia a pergunta até o limite de tentativas.</p>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Mensagem de erro (se não conseguir coletar)</Label>
                <Input
                  value={config.error_message || ""}
                  onChange={(e) => updateConfig("error_message", e.target.value)}
                  placeholder="Desculpe, não entendi. Poderia repetir?"
                  className="h-9 text-sm"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Nome da variável</Label>
                <div className="flex items-center gap-1">
                  <span className="text-sm text-muted-foreground">{"{"}</span>
                  <Input
                    value={config.variable_name || ""}
                    onChange={(e) => updateConfig("variable_name", e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))}
                    placeholder="nome_do_lead"
                    className="h-9 text-sm font-mono flex-1"
                    maxLength={30}
                  />
                  <span className="text-sm text-muted-foreground">{"}"}</span>
                </div>
                <p className="text-[10px] text-muted-foreground">Use essa variável nos próximos blocos. Ex: {"{nome_do_lead}"}</p>
              </div>
            </div>
          )}

          {/* ===== RATING NODE ===== */}
          {node.type === "rating" && (
            <RatingNodeConfig config={config} updateConfig={updateConfig} renderInfoBanner={renderInfoBanner} />
          )}


          {/* Actions */}
          <div className="flex gap-2 pt-4 border-t border-border">
            <Button onClick={handleSave} className="flex-1 h-9 text-sm">
              Salvar configuração
            </Button>
            <Button
              variant="destructive"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={() => onDelete(node.id)}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
