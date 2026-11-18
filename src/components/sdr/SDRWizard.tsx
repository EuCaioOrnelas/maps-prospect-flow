import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAccountMembers } from "@/hooks/useAccountMembers";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";

import { cn } from "@/lib/utils";
import { SDRIntelligenceStep } from "@/components/sdr/SDRIntelligenceStep";
import {
  Bot,
  Target,
  Wifi,
  Clock,
  MessageSquare,
  Brain,
  BookOpen,
  Flag,
  Sparkles,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  ArrowDown,
  Check,
  Loader2,
  CalendarCheck,
  CalendarDays,
  MonitorPlay,
  FileText,
  ShoppingCart,
  RefreshCw,
  Infinity as InfinityIcon,
  SlidersHorizontal,
  MessageCircle,
  Repeat,
  GitBranch,
  UserCheck,
  PauseCircle,
  Zap,
  Timer,
  Hourglass,
  Smile,
  Briefcase,
  Handshake,
  Gauge,
  AlignLeft,
  AlignJustify,
  AlignCenter,
  Ban,
  HelpCircle,
  TrendingUp,
  Search,
  ShieldCheck,
  PhoneCall,
  Archive,
  Columns3,
  BellRing,
  Globe,
  Instagram,
  Link2,
  Phone,
  CalendarClock,
  Tag,
  Building2,
  Users,
  Package,
  Plus,
  Trash2,
  DollarSign,
  Lock,
  Lightbulb,
  Cpu,
  Info,
  Sparkle,
  Save,
  MessagesSquare,
  type LucideIcon,
} from "lucide-react";

import {
  createAgentDraft,
  validAgentObjective,
  validSupportFaq,
  SUPPORT_PRIORITIES,
  SUPPORT_SITUATIONS,
  SDR_ACTIVATION_TRIGGERS,
  SDR_DEFAULT_DRAFT,
  SDR_INSISTENCE_OPTIONS,
  SDR_OBJECTIVES,
  normalizeSdrObjective,
  SDR_OBJECTIVE_LABEL,
  SDR_OBJECTION_OPTIONS,
  SDR_PRIORITIES,
  SDR_REPLY_DELAY_OPTIONS,
  SDR_RETURN_OPTIONS,
  SDR_SITUATIONS,
  SDR_STOP_OPTIONS,
  SDR_SUCCESS_BY_OBJECTIVE,
  SDR_WEEKDAYS,
  clearSdrDraft,
  loadSdrDraft,
  saveSdrDraft,
  type SdrDraft,
  type SdrObjective,
  type SdrSeller,
} from "@/lib/sdrConfig";
import { AI_PROVIDERS } from "@/lib/aiProviders";
import {
  SDR_ACTIVATION_MODES,
  SDR_LEAD_ORIGINS,
  SDR_OFFER_STRATEGIES,
  SDR_OPERATION_MODES,
  productPriceLabel,
} from "@/lib/sdrSales";
import { useSdrProducts } from "@/hooks/useSdrProducts";
import { SDRProductCatalog } from "@/components/sdr/SDRProductCatalog";

interface Props {
  open: boolean;
  variant?: "dialog" | "page";
  onClose: () => void;
  onCreated: () => void;
  editing?: any | null;
}

const STEPS = [
  {
    title: "Objetivo",
    icon: Target,
    headline: "Qual o objetivo do seu SDR?",
    subtitle: "Vamos definir o que ele deve buscar em toda conversa.",
  },
  {
    title: "Onde atua",
    icon: Wifi,
    headline: "Onde esse SDR vai trabalhar?",
    subtitle: "Escolha os números de WhatsApp e o horário de atendimento.",
  },
  {
    title: "Ativação",
    icon: Zap,
    headline: "Qual o gatilho de ativação?",
    subtitle: "Escolha quando o agente assume a conversa e em quanto tempo responde.",
  },
  {
    title: "Como conversa",
    icon: MessageSquare,
    headline: "Como ele deve conversar?",
    subtitle: "Tom de voz, ritmo e estilo das mensagens.",
  },
  {
    title: "Estratégia",
    icon: Brain,
    headline: "Qual a estratégia de condução?",
    subtitle: "A lógica de prioridades, insistência e objeções.",
  },
  {
    title: "Empresa",
    icon: Building2,
    headline: "Sobre a sua empresa",
    subtitle: "Usamos o perfil da empresa para o agente falar como você.",
  },
  {
    title: "Produtos",
    icon: Package,
    headline: "O que ele pode oferecer?",
    subtitle: "Cadastre cada produto e quando ele deve ser oferecido.",
  },
  {
    title: "Materiais",
    icon: BookOpen,
    headline: "O que mais ele precisa saber?",
    subtitle: "FAQ, políticas, provas sociais e links de apoio.",
  },
  {
    title: "Encerramento",
    icon: Flag,
    headline: "Quando encerrar ou insistir?",
    subtitle: "Critérios de parada, follow-up e o que fazer com o lead.",
  },
  {
    title: "Situações",
    icon: Sparkles,
    headline: "Como ele deve agir quando...",
    subtitle: "Ajuste comportamentos específicos sem escrever prompts.",
  },
  {
    title: "Inteligência",
    icon: Cpu,
    headline: "Qual IA vai pensar por ele?",
    subtitle: "Conecte sua chave da OpenAI e escolha o modelo que vai raciocinar pelo agente.",
  },
  {
    title: "Revisão",
    icon: CheckCircle2,
    headline: "Tudo pronto para ativar?",
    subtitle: "Revise as configurações antes de criar o seu SDR.",
  },
];

/** Ícones limpos por id de opção (usados em cards e seletores) */
const OPTION_ICONS: Record<string, LucideIcon> = {
  reuniao: CalendarCheck,
  demonstracao: MonitorPlay,
  proposta: FileText,
  always: InfinityIcon,
  custom: SlidersHorizontal,
  inbound_all: MessageCircle,
  first_only: MessageSquare,
  after_flow: GitBranch,
  after_transfer: UserCheck,
  manual_call: PhoneCall,
  new_opportunity: Sparkle,
  off: PauseCircle,
  immediate: Zap,
  imediato: Zap,
  smart: Brain,
  "30s": Timer,
  "1min": Hourglass,
  consultivo: Handshake,
  profissional: Briefcase,
  descontraido: Smile,
  objetivo: Target,
  baixo: Gauge,
  medio: Gauge,
  alto: Gauge,
  curtas: AlignLeft,
  medias: AlignCenter,
  longas: AlignJustify,
  nunca: Ban,
  pouco: Smile,
  normal: Smile,
  sempre: HelpCircle,
  quando_necessario: HelpCircle,
  evitar: Ban,
  muito: TrendingUp,
  natural: MessageCircle,
  abertura: Search,
  contornar: Repeat,
  explorar: Search,
  validar: ShieldCheck,
  vendedor: PhoneCall,
  inteligente: Brain,
  manual: SlidersHorizontal,
  arquivar: Archive,
  mover_pipeline: Columns3,
  avisar_vendedor: BellRing,
  aguardar: Hourglass,
  uma_pergunta: HelpCircle,
  outro_horario: CalendarClock,
  followup: Repeat,
  encerrar: Flag,
  avisar: BellRing,
  descobrir: Search,
  comparar: Columns3,
  contexto: Search,
  nunca_sem_reuniao: Lock,
  enviar: ArrowRight,
  acelerar: Zap,
  recusou: Ban,
  sem_resposta: PauseCircle,
  pediu_parar: Ban,
  venda: ShoppingCart,
  conexao: Handshake,
  necessidade: Search,
  objecoes: ShieldCheck,
  valor: TrendingUp,
};

function iconFor(id: string): LucideIcon {
  return OPTION_ICONS[id] ?? Tag;
}

/** Card no padrão do onboarding: ícone em cima, texto centralizado embaixo */
function OptionCard({
  active,
  onClick,
  title,
  hint,
  id,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  hint?: string;
  id?: string;
  icon?: LucideIcon;
}) {
  const Icon = icon ?? iconFor(id ?? "");
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex h-full w-full flex-col items-center justify-start gap-4 p-6 rounded-xl border bg-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
        active
          ? "border-primary ring-2 ring-primary/20 shadow-md"
          : "border-border hover:border-primary/40"
      )}
    >
      <span
        className={cn(
          "absolute top-3 right-3 h-5 w-5 rounded-[2px] border flex items-center justify-center transition-colors",
          active ? "bg-primary border-primary" : "border-border group-hover:border-primary/50"
        )}
      >
        {active && <Check className="h-3 w-3 text-primary-foreground" strokeWidth={3} />}
      </span>
      <span
        className={cn(
          "h-12 w-12 rounded-lg flex items-center justify-center transition-colors",
          active
            ? "bg-primary/10 text-primary"
            : "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"
        )}
      >
        <Icon className="h-6 w-6" strokeWidth={1.75} />
      </span>
      <span className="flex flex-col items-center gap-1 px-1">
        <span className="text-sm font-medium text-center text-foreground leading-snug break-words">
          {title}
        </span>
        {hint && (
          <span className="text-xs text-center text-muted-foreground leading-4 break-words">
            {hint}
          </span>
        )}
      </span>
    </button>
  );
}

/** Grade de cards no padrão do onboarding */
function CardGrid({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 }) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 items-stretch",
        cols === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"
      )}
    >
      {children}
    </div>
  );
}

/** Seletor único no formato de cards do onboarding */
function CardSelect({
  value,
  onChange,
  options,
  cols = 3,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { id: string; label: string; hint?: string }[];
  cols?: 2 | 3;
}) {
  return (
    <CardGrid cols={cols}>
      {options.map((o) => (
        <OptionCard
          key={o.id}
          id={o.id}
          title={o.label}
          hint={o.hint}
          active={value === o.id}
          onClick={() => onChange(o.id)}
        />
      ))}
    </CardGrid>
  );
}

/** Seletor múltiplo no formato de cards do onboarding */
function CardMultiSelect({
  values,
  onToggle,
  options,
  cols = 3,
}: {
  values: string[];
  onToggle: (v: string) => void;
  options: { id: string; label: string; hint?: string }[];
  cols?: 2 | 3;
}) {
  return (
    <CardGrid cols={cols}>
      {options.map((o) => (
        <OptionCard
          key={o.id}
          id={o.id}
          title={o.label}
          hint={o.hint}
          active={values.includes(o.id)}
          onClick={() => onToggle(o.id)}
        />
      ))}
    </CardGrid>
  );
}

/** Input com ícone à esquerda */
function IconInput({
  icon: Icon,
  className,
  suffix,
  ...props
}: ComponentProps<typeof Input> & { icon?: LucideIcon; suffix?: string }) {
  return (
    <div className="relative">
      {Icon && (
        <Icon
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
          strokeWidth={1.75}
        />
      )}
      <Input className={cn(Icon && "pl-9", suffix && "pr-8", className)} {...props} />
      {suffix && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
          {suffix}
        </span>
      )}
    </div>
  );
}

/** Label com ícone */
function IconLabel({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <Label className="flex items-center gap-2">
      <Icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
      {children}
    </Label>
  );
}

/** Bloco informativo (regras obrigatórias, dicas) */
function InfoBox({
  icon: Icon = Info,
  title,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex gap-3">
      <span className="h-9 w-9 shrink-0 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <div className="text-xs text-muted-foreground leading-relaxed space-y-1">{children}</div>
      </div>
    </div>
  );
}

function SectionTitle({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="h-9 w-9 shrink-0 rounded-lg bg-muted text-muted-foreground flex items-center justify-center">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </span>
      <div>
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

/** Combobox pesquisável de números de WhatsApp */
function NumbersCombobox({
  numbers,
  selected,
  onToggle,
}: {
  numbers: any[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const label =
    selected.length === 0
      ? "Selecionar números..."
      : selected.length === 1
        ? numbers.find((n) => n.id === selected[0])?.nickname ||
          numbers.find((n) => n.id === selected[0])?.display_phone_number ||
          "1 número"
        : `${selected.length} números selecionados`;

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex h-11 w-full items-center justify-between rounded-lg border border-border bg-card px-3 text-sm transition-colors hover:border-primary/40"
          >
            <span className="flex items-center gap-2 truncate">
              <Phone className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              <span className={cn("truncate", selected.length === 0 && "text-muted-foreground")}>
                {label}
              </span>
            </span>
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="p-0 w-[--radix-popover-trigger-width] bg-popover text-popover-foreground border-border shadow-lg z-50"
          align="start"
        >
          <Command
            filter={(value, search) =>
              value.toLowerCase().includes(search.toLowerCase().trim()) ? 1 : 0
            }
          >
            <CommandInput placeholder="Buscar por nome ou número..." />
            <CommandList>
              <CommandEmpty>Nenhum número encontrado.</CommandEmpty>
              <CommandGroup>
                {numbers.map((n) => {
                  const isOn = selected.includes(n.id);
                  return (
                    <CommandItem
                      key={n.id}
                      value={`${n.nickname ?? ""} ${n.display_phone_number ?? ""} ${n.phone_number_id ?? ""}`}
                      onSelect={() => onToggle(n.id)}
                      className={cn(
                        "gap-2 cursor-pointer rounded-lg px-2 py-2",
                        "data-[selected=true]:bg-muted data-[selected=true]:text-foreground",
                        isOn && "bg-primary/10 text-foreground data-[selected=true]:bg-primary/15",
                      )}
                    >
                      <Checkbox checked={isOn} className="pointer-events-none" />

                      <Phone className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                      <span className="flex flex-col">
                        <span className="text-sm text-foreground">
                          {n.nickname || n.display_phone_number || n.phone_number_id}
                        </span>
                        {n.nickname && n.display_phone_number && (
                          <span className="text-xs text-muted-foreground">
                            {n.display_phone_number}
                          </span>
                        )}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <div className="min-h-[38px] rounded-lg border border-dashed border-border/70 bg-muted/30 px-2 py-1.5 flex flex-wrap items-center gap-2">
        {selected.length === 0 ? (
          <span className="text-xs text-muted-foreground">Nenhum número selecionado ainda</span>
        ) : (
          selected.map((id) => {
            const n = numbers.find((x) => x.id === id);
            if (!n) return null;
            return (
              <Badge key={id} variant="secondary" className="gap-1.5 pl-2 pr-1 py-1 text-foreground">
                <Phone className="h-3 w-3" />
                {n.nickname || n.display_phone_number}
                <button
                  type="button"
                  onClick={() => onToggle(id)}
                  className="ml-1 rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </Badge>
            );
          })
        )}
      </div>
    </div>
  );
}


/** Combobox pesquisável de vendedores (multi-seleção) */
function SellersCombobox({
  members,
  selected,
  onToggle,
  placeholder = "Selecionar responsáveis...",
}: {
  members: any[];
  selected: SdrSeller[];
  onToggle: (seller: SdrSeller) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const options = (members || []).filter((m: any) => m.email);
  const label =
    selected.length === 0
      ? placeholder
      : selected.length === 1
        ? selected[0].name || selected[0].email
        : `${selected.length} responsáveis selecionados`;

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex h-11 w-full items-center justify-between rounded-lg border border-border bg-card px-3 text-sm transition-colors hover:border-primary/40"
          >
            <span className="flex items-center gap-2 truncate">
              <UserCheck className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              <span className={cn("truncate", selected.length === 0 && "text-muted-foreground")}>
                {label}
              </span>
            </span>
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="p-0 w-[--radix-popover-trigger-width] bg-popover text-popover-foreground border-border shadow-lg z-50"
          align="start"
        >
          <Command
            filter={(value, search) =>
              value.toLowerCase().includes(search.toLowerCase().trim()) ? 1 : 0
            }
          >
            <CommandInput placeholder="Buscar por nome ou e-mail..." />
            <CommandList>
              <CommandEmpty>Nenhum responsável encontrado.</CommandEmpty>
              <CommandGroup>
                {options.map((m: any) => {
                  const isOn = selected.some((s) => s.email === m.email);
                  return (
                    <CommandItem
                      key={m.id}
                      value={`${m.name ?? ""} ${m.email ?? ""}`}
                      onSelect={() =>
                        onToggle({ user_id: m.user_id ?? null, name: m.name || m.email, email: m.email })
                      }
                      className={cn(
                        "gap-2 cursor-pointer rounded-lg px-2 py-2",
                        "data-[selected=true]:bg-muted data-[selected=true]:text-foreground",
                        isOn && "bg-primary/10 text-foreground data-[selected=true]:bg-primary/15"
                      )}
                    >
                      <Checkbox checked={isOn} className="pointer-events-none" />
                      <UserCheck className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                      <span className="flex flex-col">
                        <span className="text-sm text-foreground">{m.name || m.email}</span>
                        <span className="text-xs text-muted-foreground">{m.email}</span>
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <div className="min-h-[38px] rounded-lg border border-dashed border-border/70 bg-muted/30 px-2 py-1.5 flex flex-wrap items-center gap-2">
        {selected.length === 0 ? (
          <span className="text-xs text-muted-foreground">Nenhum responsável selecionado ainda</span>
        ) : (
          selected.map((s) => (
            <Badge key={s.email} variant="secondary" className="gap-1.5 pl-2 pr-1 py-1 text-foreground">
              <UserCheck className="h-3 w-3" />
              {s.name || s.email}
              <button
                type="button"
                onClick={() => onToggle(s)}
                className="ml-1 rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </Badge>
          ))
        )}
      </div>
    </div>
  );
}

/** Seletor de etapa do CRM em formato de input pesquisável (tema claro e escuro) */
function StageSelect({
  stages,
  value,
  onChange,
  placeholder = "Selecionar etapa do CRM...",
  allowClear = true,
}: {
  stages: any[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  allowClear?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = stages.find((s) => s.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-11 w-full items-center justify-between rounded-lg border border-border bg-card px-3 text-sm transition-colors hover:border-primary/40"
        >
          <span className="flex items-center gap-2 truncate">
            <Columns3 className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
            <span className={cn("truncate", !current && "text-muted-foreground")}>
              {current?.name || placeholder}
            </span>
          </span>
          <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="p-0 w-[--radix-popover-trigger-width] bg-popover text-popover-foreground border-border shadow-lg z-50"
        align="start"
      >
        <Command
          filter={(v, search) => (v.toLowerCase().includes(search.toLowerCase().trim()) ? 1 : 0)}
        >
          <CommandInput placeholder="Buscar etapa..." />
          <CommandList>
            <CommandEmpty>Nenhuma etapa encontrada.</CommandEmpty>
            <CommandGroup>
              {allowClear && (
                <CommandItem
                  value="nao-alterar"
                  onSelect={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="gap-2 cursor-pointer rounded-lg px-2 py-2 text-muted-foreground data-[selected=true]:bg-muted data-[selected=true]:text-foreground"
                >
                  <Ban className="h-4 w-4" strokeWidth={1.75} />
                  Não alterar a etapa
                </CommandItem>
              )}
              {stages.map((s) => {
                const on = value === s.id;
                return (
                  <CommandItem
                    key={s.id}
                    value={s.name}
                    onSelect={() => {
                      onChange(s.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "gap-2 cursor-pointer rounded-lg px-2 py-2 text-foreground",
                      "data-[selected=true]:bg-muted data-[selected=true]:text-foreground",
                      on && "bg-primary/10 data-[selected=true]:bg-primary/15",
                    )}
                  >
                    <Columns3
                      className={cn("h-4 w-4", on ? "text-primary" : "text-muted-foreground")}
                      strokeWidth={1.75}
                    />
                    <span className="text-sm text-foreground">{s.name}</span>
                    {on && <Check className="ml-auto h-4 w-4 text-primary" strokeWidth={3} />}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}


/** Shell com header e título fixos; scroll apenas no conteúdo da etapa */
function OnboardingShell({
  step,
  total,
  headline,
  subtitle,
  children,
  footer,
  stepKey,
}: {
  step: number;
  total: number;
  headline: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  stepKey: string;
}) {
  const progress = Math.round((step / total) * 100);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [stepKey]);
  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      {/* Header fixo */}
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Bot className="h-4 w-4 text-primary" />
            Agentes de IA
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>
              {step} de {total}
            </span>
            <div className="w-32 sm:w-40 h-1 rounded-full bg-muted overflow-hidden">
              <motion.div
                className="h-full bg-primary"
                initial={false}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.4, ease: "easeOut" }}
              />
            </div>
          </div>
        </div>

        {/* Título fixo */}
        <div className="text-center mb-6 max-w-3xl mx-auto">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground mb-2">
            {headline}
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground">{subtitle}</p>
        </div>
      </div>

      {/* Conteúdo com scroll */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto pr-1">
        <AnimatePresence mode="wait">
          <motion.section
            key={stepKey}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-3xl mx-auto pb-6"
          >
            {children}
          </motion.section>
        </AnimatePresence>
      </div>

      {/* Footer fixo */}
      <div className="shrink-0 pt-4 bg-background">
        <div className="max-w-3xl mx-auto">{footer}</div>
      </div>
    </div>
  );
}

export function SDRWizard({ open, onClose, onCreated, editing, variant = "dialog" }: Props) {
  const { user, accountOwnerId } = useAuth();
  const { members } = useAccountMembers();
  const [step, setStep] = useState(1);
  const [kindChosen, setKindChosen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiKeyConnected, setAiKeyConnected] = useState(false);
  const [draft, setDraft] = useState<SdrDraft>(SDR_DEFAULT_DRAFT);
  const [numbers, setNumbers] = useState<any[]>([]);
  const [stages, setStages] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [uploadingProposal, setUploadingProposal] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const { products: catalogProducts, loading: catalogLoading, reload: reloadCatalog } = useSdrProducts();

  const isSupport = draft.objective === "suporte";
  const priorities = isSupport ? SUPPORT_PRIORITIES : SDR_PRIORITIES;

  useEffect(() => {
    if (!open) return;
    setKindChosen(Boolean(editing || loadSdrDraft()));
    setStep(1);
    if (editing) {
      setDraft({
        ...SDR_DEFAULT_DRAFT,
        name: editing.name ?? "",
        objective: normalizeSdrObjective(editing.objective),
        objective_custom: editing.objective_custom ?? "",
        whatsapp_number_ids: editing.whatsapp_number_ids ?? [],
        ai: { ...SDR_DEFAULT_DRAFT.ai, ...(editing.ai || {}) },
        schedule: { ...SDR_DEFAULT_DRAFT.schedule, ...(editing.schedule || {}) },
        triggers: { ...SDR_DEFAULT_DRAFT.triggers, ...(editing.triggers || {}) },
        personality: { ...SDR_DEFAULT_DRAFT.personality, ...(editing.personality || {}) },
        strategy: { ...SDR_DEFAULT_DRAFT.strategy, ...(editing.strategy || {}) },
        knowledge: { ...SDR_DEFAULT_DRAFT.knowledge, ...(editing.knowledge || {}) },
        closing: { ...SDR_DEFAULT_DRAFT.closing, ...(editing.closing || {}) },
        situations: { ...SDR_DEFAULT_DRAFT.situations, ...(editing.situations || {}) },
        operation_mode: editing.operation_mode === "venda_direta" ? "venda_direta" : "tradicional",
        offer_strategy: ["especifico", "selecionados", "inteligente"].includes(editing.offer_strategy)
          ? editing.offer_strategy
          : "inteligente",
        catalog_product_ids: [],
        activation_mode: ["todos", "oportunidades", "oportunidades_novos", "personalizado"].includes(
          editing.activation_mode
        )
          ? editing.activation_mode
          : "todos",
        allowed_origins: Array.isArray(editing.allowed_origins)
          ? editing.allowed_origins
          : ["oportunidades", "prospeccao"],
        exclude_crm: Boolean(editing.exclude_crm),
        exclude_clients: Boolean(editing.exclude_clients),
        exclude_human_owned: Boolean(editing.exclude_human_owned),
      });
      // Produtos do catálogo já vinculados a este SDR
      supabase
        .from("sdr_agent_products" as any)
        .select("product_id")
        .eq("agent_id", editing.id)
        .then(({ data }) => {
          const ids = (data ?? []).map((r: any) => r.product_id).filter(Boolean);
          if (ids.length) setDraft((d) => ({ ...d, catalog_product_ids: ids }));
        });
    } else {
      const stored = loadSdrDraft();
      if (stored?.draft) {
        setDraft({ ...SDR_DEFAULT_DRAFT, ...stored.draft });
        setStep(Math.min(Math.max(stored.step || 1, 1), STEPS.length));
        toast.info("Rascunho retomado de onde você parou");
      } else {
        setDraft(SDR_DEFAULT_DRAFT);
      }
    }
  }, [open, editing]);

  /** Autosave do rascunho (apenas na criação) */
  useEffect(() => {
    if (!open || editing || !kindChosen) return;
    if (!draft.name.trim() && step === 1) return;
    saveSdrDraft(draft, step);
  }, [open, editing, draft, step, kindChosen]);

  useEffect(() => {
    if (!open || !accountOwnerId) return;
    supabase
      .from("user_waba_connections")
      .select("id,nickname,display_phone_number,phone_number_id")
      .eq("owner_user_id", accountOwnerId)
      .then(({ data }) => setNumbers(data ?? []));

    supabase
      .from("pipeline_stages")
      .select("id,name,position")
      .eq("owner_user_id", accountOwnerId)
      .order("position")
      .then(({ data }) => setStages(data ?? []));

    supabase
      .from("wiize_message_templates")
      .select("id,name,body")
      .eq("owner_user_id", accountOwnerId)
      .eq("archived", false)
      .then(({ data }) => setTemplates(data ?? []));
  }, [open, accountOwnerId]);

  /** Puxa o perfil da empresa (e produtos) para pré-preencher o conhecimento */
  useEffect(() => {
    if (!open || !accountOwnerId || editing || profileLoaded) return;
    (async () => {
      const [{ data: profileData }, { data: services }] = await Promise.all([
        supabase
          .from("company_profiles" as any)
          .select("*")
          .eq("user_id", accountOwnerId)
          .maybeSingle(),
        supabase
          .from("company_services")
          .select("name, average_ticket, description")
          .eq("owner_user_id", accountOwnerId),
      ]);
      const p: any = profileData || {};
      setDraft((d) => ({
        ...d,
        knowledge: {
          ...d.knowledge,
          company: d.knowledge.company || p.company_name
            ? [p.company_name, p.company_objective].filter(Boolean).join(". ") || d.knowledge.company
            : d.knowledge.company,
          niche: d.knowledge.niche || p.company_niche || "",
          audience: d.knowledge.audience || p.company_target_audience || "",
          differentials: d.knowledge.differentials || p.company_differential || "",
          products: d.knowledge.products || p.company_products || "",
          products_list:
            d.objective !== "suporte" && services && services.length
              ? services.map((s: any) => ({
                  name: s.name || "",
                  description: s.description || "",
                  when_to_offer: "",
                  price: s.average_ticket ? `R$ ${Number(s.average_ticket).toLocaleString("pt-BR")}` : "",
                }))
              : d.knowledge.products_list,
        },
      }));
      setProfileLoaded(true);
    })();
  }, [open, accountOwnerId, editing, profileLoaded]);

  const set = <K extends keyof SdrDraft>(key: K, value: SdrDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const patch = <K extends keyof SdrDraft>(key: K, value: Partial<SdrDraft[K]>) =>
    setDraft((d) => ({ ...d, [key]: { ...(d[key] as any), ...(value as any) } }));

  /** Upload da proposta em PDF (bucket privado, uma pasta por conta) */
  const uploadProposal = async (file: File) => {
    if (!accountOwnerId) return;
    if (file.type !== "application/pdf") {
      toast.error("Envie um arquivo PDF.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error("O PDF precisa ter no máximo 15 MB.");
      return;
    }
    setUploadingProposal(true);
    try {
      const path = `${accountOwnerId}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
      const { error } = await supabase.storage
        .from("sdr-proposals")
        .upload(path, file, { contentType: "application/pdf", upsert: true });
      if (error) throw error;
      patch("closing", { proposal_file: { url: path, name: file.name, path } });
      toast.success("Proposta anexada ao agente.");
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível enviar o PDF.");
    } finally {
      setUploadingProposal(false);
    }
  };


  const toggleArray = (arr: string[], id: string) =>
    arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];

  const productsValid = draft.knowledge.products_list.every(
    (p) => p.name.trim().length >= 2 && p.description.trim().length >= 5 && p.when_to_offer.trim().length >= 5
  );

  const canProceed = useMemo(() => {
    switch (step) {
      case 1:
        return validAgentObjective(draft);
      case 2:
        return draft.whatsapp_number_ids.length > 0;
      case 3:
        return draft.triggers.activation.length > 0;
      case 6:
        return (
          draft.knowledge.company.trim().length >= 5 &&
          draft.knowledge.niche.trim().length >= 2 &&
          draft.knowledge.audience.trim().length >= 3 &&
          (isSupport || draft.knowledge.differentials.trim().length >= 3)
        );
      case 7:
        if (isSupport) return validSupportFaq(draft.knowledge.faq_list);
        // No modo venda direta, o catálogo comercial substitui a lista simples de produtos.
        if (draft.operation_mode === "venda_direta") return true;
        return draft.knowledge.products_list.length > 0 && productsValid;
      case 9:
        return (
          draft.closing.after_limit_actions.length > 0 &&
          (!draft.closing.after_limit_actions.includes("mover_pipeline") ||
            !!draft.closing.after_limit_stage_id)
        );
      case 11:
        return aiKeyConnected;
      default:
        return true;
    }
  }, [step, draft, productsValid, aiKeyConnected]);

  const handleSave = async () => {
    if (!user || !accountOwnerId) return;
    if (!validAgentObjective(draft) || (isSupport && !validSupportFaq(draft.knowledge.faq_list))) {
      toast.error("Preencha o objetivo e complete as perguntas e respostas iniciadas.");
      return;
    }
    setSaving(true);
    try {
      const { data: activeAgents, error: activeAgentsError } = await supabase
        .from("sdr_agents" as any)
        .select("id,name,whatsapp_number_ids")
        .eq("owner_user_id", accountOwnerId)
        .eq("status", "active");
      if (activeAgentsError) throw activeAgentsError;
      const existingAgents = (activeAgents ?? []) as unknown as Array<{
        id: string;
        name: string;
        whatsapp_number_ids: string[];
      }>;
      const conflictingAgent = existingAgents.find((agent) =>
        agent.id !== editing?.id &&
        (agent.whatsapp_number_ids ?? []).some((id) => draft.whatsapp_number_ids.includes(id))
      );
      if (conflictingAgent) {
        throw new Error(`Um dos números selecionados já está vinculado ao agente “${conflictingAgent.name}”.`);
      }
      const payload: any = {
        owner_user_id: accountOwnerId,
        created_by: user.id,
        name: draft.name.trim(),
        objective: normalizeSdrObjective(draft.objective),
        objective_custom: draft.objective_custom.trim() || null,
        whatsapp_number_ids: draft.whatsapp_number_ids,
        schedule: draft.schedule,
        triggers: draft.triggers,
        personality: { ...draft.personality },
        strategy: draft.strategy,
        knowledge: { ...draft.knowledge, ...(isSupport ? { products: "", products_list: [], faq_list: draft.knowledge.faq_list.filter((f) => f.question.trim() && f.answer.trim()) } : {}), ai: undefined },
        closing: {
          ...draft.closing,
          success_criteria: [SDR_SUCCESS_BY_OBJECTIVE[draft.objective as SdrObjective]],
        },
        situations: draft.situations,
        ai: { provider: "openai", model: draft.ai.model || "gpt-4o-mini" },
        operation_mode: isSupport ? "tradicional" : draft.operation_mode,
        offer_strategy: draft.offer_strategy,
        activation_mode: draft.activation_mode,
        allowed_origins: draft.activation_mode === "personalizado" ? draft.allowed_origins : null,
        exclude_crm: draft.exclude_crm,
        exclude_clients: draft.exclude_clients,
        exclude_human_owned: draft.exclude_human_owned,
      };
      const q = editing
        ? supabase.from("sdr_agents" as any).update(payload).eq("id", editing.id)
        : supabase.from("sdr_agents" as any).insert(payload).select("id").maybeSingle();
      const { data: savedAgent, error } = await q;
      if (error) throw error;

      // Vínculo dos produtos do catálogo com o agente (modo venda direta)
      const agentId: string | undefined = editing?.id ?? (savedAgent as any)?.id;
      if (agentId) {
        await supabase.from("sdr_agent_products" as any).delete().eq("agent_id", agentId);
        if (!isSupport && draft.operation_mode === "venda_direta" && draft.catalog_product_ids.length) {
          const rows = draft.catalog_product_ids.map((product_id) => ({
            agent_id: agentId,
            product_id,
            owner_user_id: accountOwnerId,
          }));
          const { error: linkError } = await supabase.from("sdr_agent_products" as any).insert(rows);
          if (linkError) throw linkError;
        }
      }
      if (!editing) clearSdrDraft();
      toast.success(editing ? "Agente atualizado com sucesso" : "Agente criado com sucesso");
      onCreated();
      onClose();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar SDR");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraft = () => {
    saveSdrDraft(draft, step);
    toast.success("Rascunho salvo. Ele aparece na lista de agentes para você continuar depois.");
    onClose();
  };

  const StepIcon = STEPS[step - 1].icon;
  const stepDef = isSupport && step === 1
    ? { ...STEPS[0], headline: "Qual o objetivo do atendimento?", subtitle: "Descreva como o agente deve ajudar as empresas em cada conversa." }
    : isSupport && step === 5
      ? { ...STEPS[4], headline: "Como conduzir o atendimento?", subtitle: "Defina as prioridades para entender o problema, orientar e encaminhar à equipe." }
    : isSupport && step === 8
      ? { ...STEPS[7], headline: "Quais orientações ele deve seguir?", subtitle: "Políticas de atendimento, informações complementares e links de apoio." }
    : isSupport && step === 7
    ? { ...STEPS[6], title: "Perguntas e respostas", headline: "Como ajudar seus contatos?", subtitle: "Perguntas e respostas oficiais são opcionais." }
    : isSupport && step === 9
      ? { ...STEPS[8], headline: "Quando concluir o atendimento?", subtitle: "Defina a resolução, retomadas opcionais e o destino no CRM." }
    : { ...STEPS[step - 1], headline: STEPS[step - 1].headline.replace("seu SDR", "seu agente").replace("esse SDR", "esse agente"), subtitle: STEPS[step - 1].subtitle.replace(/SDR/g, "agente") };

  const updateProduct = (i: number, field: string, value: string) =>
    setDraft((d) => ({
      ...d,
      knowledge: {
        ...d.knowledge,
        products_list: d.knowledge.products_list.map((p, idx) =>
          idx === i ? { ...p, [field]: value } : p
        ),
      },
    }));

  const updateFaq = (i: number, field: string, value: string) =>
    setDraft((d) => ({
      ...d,
      knowledge: {
        ...d.knowledge,
        faq_list: d.knowledge.faq_list.map((f, idx) => (idx === i ? { ...f, [field]: value } : f)),
      },
    }));

  const updateLink = (i: number, field: string, value: string) =>
    setDraft((d) => ({
      ...d,
      knowledge: {
        ...d.knowledge,
        links_list: d.knowledge.links_list.map((l, idx) =>
          idx === i ? { ...l, [field]: value } : l
        ),
      },
    }));

  const body = (
    <div className="py-1 space-y-6">
      {/* 1 - Objetivo */}
      {step === 1 && (
        <>
          <div className="space-y-2">
            <IconLabel icon={Bot}>Nome do agente</IconLabel>
            <IconInput
              icon={Bot}
              value={draft.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder={isSupport ? "Ex.: Suporte empresarial" : "Ex.: Agente Comercial"}
            />
          </div>
          <div className="space-y-3">
            <IconLabel icon={Target}>Objetivo principal</IconLabel>
            {isSupport ? (
              <Textarea rows={5} value={draft.objective_custom}
                onChange={(e) => set("objective_custom", e.target.value)}
                placeholder="Ex.: orientar empresas sobre abertura de sinistros, identificar o problema, explicar os documentos necessários e encaminhar casos sensíveis para a equipe."
                aria-label="Objetivo do atendimento" />
            ) : <CardSelect
              value={draft.objective}
              onChange={(v) => set("objective", v as SdrObjective)}
              options={SDR_OBJECTIVES}
            />}
            <p className="text-xs text-muted-foreground">
              Esse será o objetivo buscado em todas as conversas e também o critério de sucesso do agente.
            </p>
          </div>

          {!isSupport && <div className="space-y-3">
            <IconLabel icon={ShoppingCart}>Modo de operação</IconLabel>
            <CardSelect
              value={draft.operation_mode}
              onChange={(v) => set("operation_mode", v as any)}
              options={SDR_OPERATION_MODES}
            />
            {draft.operation_mode === "venda_direta" && (
              <InfoBox icon={ShieldCheck} title="Venda direta com regras claras">
                <p>
                  O agente passa a apresentar produtos, preços e propostas do <strong>catálogo
                  comercial</strong> (etapa Produtos). Ele nunca inventa preço, desconto ou condição:
                  só usa o que você cadastrou, e encaminha para um humano quando o pedido sai dos
                  limites autorizados.
                </p>
              </InfoBox>
            )}
          </div>}
          {draft.objective === "proposta" && draft.operation_mode !== "venda_direta" && (
            <div className="space-y-3">
              <SectionTitle
                icon={FileText}
                title="Proposta em PDF"
                hint="O arquivo fica guardado com segurança e só é enviado ao lead quando o agente concluir o objetivo."
              />
              {draft.closing.proposal_file ? (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                  <span className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">
                      {draft.closing.proposal_file.name}
                    </p>
                    <p className="text-xs text-muted-foreground">PDF armazenado com segurança</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    onClick={() => patch("closing", { proposal_file: null })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <label
                  className={cn(
                    "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center cursor-pointer transition-colors hover:border-primary/40",
                    uploadingProposal && "pointer-events-none opacity-60"
                  )}
                >
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) uploadProposal(file);
                      e.target.value = "";
                    }}
                  />
                  {uploadingProposal ? (
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  ) : (
                    <FileText className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
                  )}
                  <span className="text-sm font-medium text-foreground">
                    {uploadingProposal ? "Enviando arquivo..." : "Enviar proposta em PDF"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Somente PDF, até 15 MB. Enviado automaticamente ao lead no fechamento.
                  </span>
                </label>
              )}
            </div>
          )}
        </>
      )}


      {/* 2 - Onde atua */}
      {step === 2 && (
        <>
          <div className="space-y-2">
            <IconLabel icon={Phone}>Números de WhatsApp (Meta)</IconLabel>
            {numbers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum número conectado. Conecte um número Meta em Meta → Números.
              </p>
            ) : (
              <NumbersCombobox
                numbers={numbers}
                selected={draft.whatsapp_number_ids}
                onToggle={(id) =>
                  set("whatsapp_number_ids", toggleArray(draft.whatsapp_number_ids, id))
                }
              />
            )}
          </div>

          <div className="space-y-4">
            <IconLabel icon={Clock}>Horário de atendimento</IconLabel>
            <CardSelect
              cols={2}
              value={draft.schedule.mode}
              onChange={(v) => patch("schedule", { mode: v as any })}
              options={[
                { id: "always", label: "Sempre ativo", hint: "24 horas, todos os dias" },
                { id: "custom", label: "Personalizado", hint: "Dias e horários definidos" },
              ]}
            />
            {draft.schedule.mode === "custom" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <IconLabel icon={CalendarDays}>Dias da semana</IconLabel>
                  <div className="flex flex-wrap gap-2">
                    {SDR_WEEKDAYS.map((d) => {
                      const on = draft.schedule.days.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() =>
                            patch("schedule", {
                              days: on
                                ? draft.schedule.days.filter((x) => x !== d.id)
                                : [...draft.schedule.days, d.id],
                            })
                          }
                          className={cn(
                            "inline-flex items-center gap-2 h-10 px-3 rounded-lg text-sm border bg-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
                            on
                              ? "border-primary ring-2 ring-primary/20 shadow-md text-foreground font-semibold"
                              : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                          )}
                        >
                          <CalendarDays
                            className={cn("h-4 w-4", on ? "text-primary" : "text-muted-foreground")}
                            strokeWidth={1.75}
                          />
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <IconLabel icon={Clock}>Início</IconLabel>
                    <IconInput
                      type="time"
                      suffix="h"
                      value={draft.schedule.start}
                      onChange={(e) => patch("schedule", { start: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-2">
                      <span className="h-4 w-4" />
                      Fim
                    </Label>
                    <IconInput
                      type="time"
                      suffix="h"
                      value={draft.schedule.end}
                      onChange={(e) => patch("schedule", { end: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-medium">Fila fora do horário</p>
                <p className="text-xs text-muted-foreground">
                  Mensagens fora do horário são enviadas no próximo horário útil.
                </p>
              </div>
              <Switch
                checked={draft.schedule.queue_outside_hours}
                onCheckedChange={(v) => patch("schedule", { queue_outside_hours: v })}
              />
            </div>
          </div>
        </>
      )}

      {/* 3 - Ativação */}
      {step === 3 && (
        <>
          <div className="space-y-3">
            <SectionTitle
              icon={Zap}
              title="Gatilhos de ativação"
              hint="Pode marcar mais de um. Por padrão o agente atua livre no WhatsApp."
            />
            <CardMultiSelect
              values={draft.triggers.activation}
              onToggle={(id) =>
                patch("triggers", { activation: id === "after_flow"
                  ? (draft.triggers.activation.includes(id) ? [] : [id])
                  : toggleArray(draft.triggers.activation.filter((value) => value !== "after_flow"), id) })
              }
              options={isSupport ? SDR_ACTIVATION_TRIGGERS.filter((t) => t.id !== "approach_reply") : SDR_ACTIVATION_TRIGGERS}
            />
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={ShieldCheck}
              title="Quem o agente pode atender"
              hint="Controle rigoroso de origem: o agente só responde contatos dentro das regras abaixo. A verificação acontece no servidor a cada mensagem — a IA não pode liberar ninguém."
            />
            <CardSelect
              value={draft.activation_mode}
              onChange={(v) => set("activation_mode", v as any)}
              options={SDR_ACTIVATION_MODES}
            />
            {draft.activation_mode === "personalizado" && (
              <div className="space-y-2">
                <IconLabel icon={GitBranch}>Origens permitidas</IconLabel>
                <div className="grid sm:grid-cols-2 gap-2">
                  {SDR_LEAD_ORIGINS.map((origin) => {
                    const on = draft.allowed_origins.includes(origin.id);
                    return (
                      <button
                        key={origin.id}
                        type="button"
                        onClick={() =>
                          set("allowed_origins", toggleArray(draft.allowed_origins, origin.id))
                        }
                        className={cn(
                          "flex items-center gap-2 h-10 px-3 rounded-lg text-sm border bg-card transition-all",
                          on
                            ? "border-primary ring-2 ring-primary/20 text-foreground font-medium"
                            : "border-border text-muted-foreground hover:border-primary/40"
                        )}
                      >
                        <Check className={cn("h-4 w-4", on ? "text-primary" : "text-transparent")} />
                        {origin.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {draft.activation_mode !== "todos" && (
              <div className="space-y-2">
                <IconLabel icon={Ban}>Exclusões automáticas</IconLabel>
                {[
                  {
                    key: "exclude_crm",
                    label: "Excluir contatos que já estão no CRM",
                    hint: "Recomendado: não interferir em relacionamentos existentes",
                  },
                  {
                    key: "exclude_clients",
                    label: "Excluir quem já é cliente",
                    hint: "Contatos com negócio ativo registrado nas vendas",
                  },
                  {
                    key: "exclude_human_owned",
                    label: "Excluir conversas com responsável humano",
                    hint: "Contatos que já têm um vendedor responsável",
                  },
                ].map((o) => (
                  <div
                    key={o.key}
                    className="flex items-center justify-between rounded-xl border border-border p-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">{o.label}</p>
                      <p className="text-xs text-muted-foreground">{o.hint}</p>
                    </div>
                    <Switch
                      checked={(draft as any)[o.key]}
                      onCheckedChange={(v) => set(o.key as any, v as any)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={Timer}
              title="Tempo para responder"
              hint="Quanto tempo o agente espera antes de enviar a resposta. Respostas instantâneas entregam menos e parecem robô."
            />
            <CardSelect
              value={draft.triggers.reply_delay}
              onChange={(v) => patch("triggers", { reply_delay: v as any })}
              options={SDR_REPLY_DELAY_OPTIONS}
            />
            {draft.triggers.reply_delay === "smart" && (
              <InfoBox icon={Brain} title="Como a pausa inteligente funciona">
                <p>
                  A IA soma o tempo de leitura da mensagem do contato (20 a 30 segundos para "abrir e
                  ler") com o tempo que um humano levaria para digitar a resposta, com base no tamanho
                  e na complexidade do texto.
                </p>
                <p>
                  O resultado é usado como atraso real do envio, deixando a conversa natural e sem
                  cara de robô.
                </p>
              </InfoBox>
            )}
            {draft.triggers.reply_delay === "custom" && (
              <IconInput
                icon={Timer}
                type="number"
                min={0}
                suffix="s"
                value={draft.triggers.reply_delay_custom_seconds}
                onChange={(e) =>
                  patch("triggers", { reply_delay_custom_seconds: Number(e.target.value) })
                }
                placeholder="Segundos"
              />
            )}
          </div>

          <div className="space-y-2">
            <SectionTitle icon={Repeat} title="Conversas iniciadas pelo agente" />
            {[
              { key: "outbound_prospect", label: "Prospectar automaticamente", icon: Search },
              { key: "outbound_followup", label: "Fazer follow-up", icon: Repeat },
              { key: "outbound_reactivate", label: "Reativar oportunidades", icon: RefreshCw },
            ].filter((o) => !isSupport || o.key === "outbound_followup").map((o) => (
              <div
                key={o.key}
                className="flex items-center justify-between rounded-xl border border-border p-3"
              >
                <span className="flex items-center gap-2 text-sm text-foreground">
                  <o.icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                  {o.label}
                </span>
                <Switch
                  checked={(draft.triggers as any)[o.key]}
                  onCheckedChange={(v) => patch("triggers", { [o.key]: v } as any)}
                />
              </div>
            ))}
          </div>
        </>
      )}

      {/* 4 - Como conversa */}
      {step === 4 && (
        <>
          <div className="space-y-3">
            <SectionTitle icon={MessageSquare} title="Tom de voz" hint="Define a forma como ele fala." />
            <CardSelect
              value={draft.personality.tone}
              onChange={(v) => patch("personality", { tone: v as any })}
              options={[
                { id: "consultivo", label: "Consultivo", hint: "Pergunta, escuta e orienta" },
                { id: "profissional", label: "Profissional", hint: "Sério, técnico e direto" },
                { id: "descontraido", label: "Descontraído", hint: "Leve, próximo e informal" },
                { id: "objetivo", label: "Objetivo", hint: "Curto, prático, sem rodeios" },
              ]}
            />
          </div>

          <div className="space-y-3">
            <SectionTitle icon={Gauge} title="Formalidade" />
            <CardSelect
              cols={3}
              value={draft.personality.formality}
              onChange={(v) => patch("personality", { formality: v as any })}
              options={[
                { id: "baixo", label: "Baixa", hint: "Você, linguagem do dia a dia" },
                { id: "medio", label: "Média", hint: "Cordial e profissional" },
                { id: "alto", label: "Alta", hint: "Formal, sem gírias" },
              ]}
            />
          </div>

          <div className="space-y-3">
            <SectionTitle icon={AlignLeft} title="Tamanho das respostas" />
            <CardSelect
              cols={3}
              value={draft.personality.length}
              onChange={(v) => patch("personality", { length: v as any })}
              options={[
                { id: "curtas", label: "Curtas", hint: "Até 2 linhas por mensagem" },
                { id: "medias", label: "Médias", hint: "3 a 4 linhas" },
                { id: "longas", label: "Longas", hint: "Explicações completas" },
              ]}
            />
          </div>

          <div className="space-y-3">
            <SectionTitle icon={Smile} title="Uso de emojis" />
            <CardSelect
              cols={3}
              value={draft.personality.emojis}
              onChange={(v) => patch("personality", { emojis: v as any })}
              options={[
                { id: "nunca", label: "Nunca" },
                { id: "pouco", label: "Pouco", hint: "Só quando faz sentido" },
                { id: "normal", label: "Normal", hint: "Conversa mais leve" },
              ]}
            />
          </div>

          <div className="space-y-3">
            <SectionTitle icon={HelpCircle} title="Perguntas ao lead" />
            <CardSelect
              cols={3}
              value={draft.personality.questions}
              onChange={(v) => patch("personality", { questions: v as any })}
              options={[
                { id: "sempre", label: "Sempre", hint: "Termina toda mensagem perguntando" },
                { id: "quando_necessario", label: "Quando necessário" },
                { id: "evitar", label: "Evitar", hint: "Só afirma e conduz" },
              ]}
            />
          </div>

          <InfoBox icon={ShieldCheck} title="Regras do atendimento">
            {isSupport ? <><p>Responde com base nos materiais oficiais, sem inventar procedimentos, coberturas ou prazos.</p><p>Não solicita senhas, códigos ou dados de cartão; encaminha à equipe quando necessário.</p></> : <>

            <p>• O agente sempre conduz a conversa e nunca devolve o comando ao lead.</p>
            <p>• Ele nunca espera o lead decidir sozinho: toda mensagem termina com um próximo passo.</p>
            <p>• Uma pergunta por vez, sem textão e sem inventar informação.</p></>}
          </InfoBox>
        </>
      )}

      {/* 5 - Estratégia */}
      {step === 5 && (
        <>
          <div className="space-y-3">
            <SectionTitle
              icon={Brain}
              title="Lógica de prioridades da IA"
              hint="É assim que ele conduz toda conversa, na ordem."
            />
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
              <div className="flex flex-col gap-2">
                {priorities.map((p, i) => {
                  const Icon = iconFor(p.id);
                  return (
                    <div key={p.id} className="flex flex-col">
                      <div className="flex items-center gap-3 rounded-xl border border-border p-3">
                        <span className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                          <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {i + 1}. {p.label}
                          </p>
                          <p className="text-xs text-muted-foreground">{p.hint}</p>
                        </div>
                      </div>
                      {i < priorities.length - 1 && (
                        <div className="flex justify-center py-1">
                          <ArrowDown className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={TrendingUp}
              title={isSupport ? "Persistência no atendimento" : "Pode insistir?"}
              hint={isSupport ? "Respeite o ritmo do contato, sem pressão para contratar." : "Define quantas vezes o agente tenta contornar um agora não antes de recuar."}
            />
            <CardSelect
              cols={3}
              value={draft.strategy.insistence}
              onChange={(v) => patch("strategy", { insistence: v as any })}
              options={isSupport ? [{ id: "pouco", label: "Respeitar o ritmo" }, { id: "medio", label: "Confirmar e orientar" }, { id: "muito", label: "Acompanhar com atenção" }] : SDR_INSISTENCE_OPTIONS}
            />
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={Target}
              title="Quando voltar ao objetivo?"
              hint="Depois de responder uma dúvida ou desviar de assunto, em que momento ele retoma o objetivo principal."
            />
            <CardSelect
              cols={3}
              value={draft.strategy.return_to_goal}
              onChange={(v) => patch("strategy", { return_to_goal: v as any })}
              options={SDR_RETURN_OPTIONS}
            />
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={ShieldCheck}
              title={isSupport ? "Se surgir uma dificuldade" : "Se surgir objeção"}
              hint={isSupport ? "Como reagir quando o contato precisa de mais ajuda." : "Como reagir diante de dúvidas sobre preço, tempo ou confiança."}
            />
            <CardSelect
              value={draft.strategy.on_objection}
              onChange={(v) => patch("strategy", { on_objection: v as any })}
              options={isSupport ? [{ id: "explorar", label: "Investigar o problema" }, { id: "validar", label: "Acolher e orientar" }, { id: "vendedor", label: "Encaminhar à equipe" }] : SDR_OBJECTION_OPTIONS}
            />
            {draft.strategy.on_objection === "vendedor" && (
              <div className="space-y-2">
                <IconLabel icon={UserCheck}>{isSupport ? "Quem deve assumir o atendimento?" : "Qual vendedor deve assumir?"}</IconLabel>
                <SellersCombobox
                  members={members}
                  selected={draft.strategy.handoff_sellers}
                  onToggle={(seller) =>
                    patch("strategy", {
                      handoff_sellers: draft.strategy.handoff_sellers.some(
                        (x) => x.email === seller.email
                      )
                        ? draft.strategy.handoff_sellers.filter((x) => x.email !== seller.email)
                        : [...draft.strategy.handoff_sellers, seller],
                    })
                  }
                  placeholder={isSupport ? "Selecionar responsável..." : "Selecionar vendedor..."}
                />
                <p className="text-xs text-muted-foreground">
                  Ao transferir, o vendedor recebe um e-mail com o resumo, o número do lead e o número
                  de WhatsApp usado na conversa, e passa a ser o responsável pela conversa no chat.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={UserCheck}
              title={isSupport ? "Atualizações no CRM" : "Quem recebe as reuniões marcadas"}
              hint={isSupport ? "Escolha as etapas ao resolver ou transferir a solicitação." : "O agente consulta a agenda dos responsáveis e oferece horários livres."}
            />
            {!isSupport && <>
            <SellersCombobox
              members={members}
              selected={draft.strategy.meeting_sellers}
              onToggle={(seller) =>
                patch("strategy", {
                  meeting_sellers: draft.strategy.meeting_sellers.some((x) => x.email === seller.email)
                    ? draft.strategy.meeting_sellers.filter((x) => x.email !== seller.email)
                    : [...draft.strategy.meeting_sellers, seller],
                })
              }
              placeholder="Selecionar vendedores..."
            />
            <CardSelect
              cols={2}
              value={draft.strategy.meeting_distribution}
              onChange={(v) => patch("strategy", { meeting_distribution: v as any })}
              options={[
                {
                  id: "round_robin",
                  label: "Distribuir igualmente",
                  hint: "Cada nova reunião vai para o vendedor com menos compromissos futuros",
                },
                {
                  id: "fixo",
                  label: "Sempre o primeiro",
                  hint: "Todas as reuniões vão para o primeiro vendedor da lista",
                },
              ]}
            />
            </>}
            {stages.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <IconLabel icon={Target}>Etapa do CRM quando o objetivo for concluído</IconLabel>
                  <StageSelect
                    stages={stages}
                    value={draft.closing.meeting_stage_id}
                    onChange={(id) => patch("closing", { meeting_stage_id: id })}
                  />
                </div>
                <div className="space-y-1.5">
                  <IconLabel icon={UserCheck}>Etapa do CRM ao transferir para um humano</IconLabel>
                  <StageSelect
                    stages={stages}
                    value={draft.closing.handoff_stage_id}
                    onChange={(id) => patch("closing", { handoff_stage_id: id })}
                  />
                </div>
              </div>
            )}

          </div>
        </>
      )}

      {/* 6 - Empresa */}
      {step === 6 && (
        <>
          <InfoBox icon={Sparkles} title="Preenchemos com o perfil da sua empresa">
            <p>
              Puxamos o que já existe no seu perfil da Wiize. Complete o que faltar, pois esses dados também
              deixam sua prospecção mais precisa.
            </p>
          </InfoBox>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <IconLabel icon={Building2}>Sobre a empresa</IconLabel>
              <Textarea
                rows={4}
                value={draft.knowledge.company}
                onChange={(e) => patch("knowledge", { company: e.target.value })}
                placeholder="O que a empresa faz, há quanto tempo e qual resultado entrega"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <IconLabel icon={Target}>Nicho</IconLabel>
                <IconInput
                  icon={Target}
                  value={draft.knowledge.niche}
                  onChange={(e) => patch("knowledge", { niche: e.target.value })}
                  placeholder="Ex.: Marketing digital"
                />
              </div>
              <div className="space-y-1.5">
                <IconLabel icon={Users}>Público-alvo</IconLabel>
                <IconInput
                  icon={Users}
                  value={draft.knowledge.audience}
                  onChange={(e) => patch("knowledge", { audience: e.target.value })}
                  placeholder="Ex.: Clínicas e consultórios"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <IconLabel icon={Sparkles}>Diferenciais</IconLabel>
              <Textarea
                rows={3}
                value={draft.knowledge.differentials}
                onChange={(e) => patch("knowledge", { differentials: e.target.value })}
                placeholder="Por que escolher a sua empresa e não a concorrência"
              />
            </div>
          </div>
        </>
      )}

      {/* 7 - Produtos */}
      {step === 7 && !isSupport && draft.operation_mode === "venda_direta" && (
        <div className="space-y-4">
          <InfoBox icon={Package} title="Catálogo comercial">
            <p>
              No modo venda direta, o agente só pode oferecer produtos do <strong>catálogo
              comercial</strong>, com os preços e condições cadastrados nele. Nada é inventado.
            </p>
          </InfoBox>

          <div className="space-y-3">
            <SectionTitle
              icon={Brain}
              title="Estratégia de oferta"
              hint="Como o agente escolhe o que vender para cada lead."
            />
            <CardSelect
              value={draft.offer_strategy}
              onChange={(v) => set("offer_strategy", v as any)}
              options={SDR_OFFER_STRATEGIES}
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <SectionTitle
                icon={Package}
                title="Produtos disponíveis para este SDR"
                hint={
                  draft.offer_strategy === "inteligente" && draft.catalog_product_ids.length === 0
                    ? "Sem seleção, a venda inteligente considera todos os produtos ativos do catálogo."
                    : "Marque os produtos que este SDR pode oferecer."
                }
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 shrink-0"
                onClick={() => setCatalogOpen(true)}
              >
                <Plus className="h-4 w-4" /> Gerenciar catálogo
              </Button>
            </div>

            {catalogLoading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : catalogProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center">
                <Package className="h-7 w-7 mx-auto text-muted-foreground" strokeWidth={1.5} />
                <p className="mt-2 text-sm font-medium text-foreground">Catálogo vazio</p>
                <p className="text-xs text-muted-foreground">
                  Cadastre produtos com preços e condições para o agente vender.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 gap-1.5"
                  onClick={() => setCatalogOpen(true)}
                >
                  <Plus className="h-4 w-4" /> Cadastrar produto
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {catalogProducts.map((p) => {
                  const on = draft.catalog_product_ids.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        set("catalog_product_ids", toggleArray(draft.catalog_product_ids, p.id))
                      }
                      className={cn(
                        "w-full flex items-center gap-3 rounded-xl border bg-card p-3 text-left transition-all",
                        on
                          ? "border-primary ring-2 ring-primary/20"
                          : "border-border hover:border-primary/40",
                        !p.active && "opacity-50"
                      )}
                    >
                      <span
                        className={cn(
                          "h-9 w-9 rounded-lg flex items-center justify-center shrink-0",
                          on ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                        )}
                      >
                        <Package className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground truncate">{p.name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {productPriceLabel(p)}
                          {(p.segments ?? []).length ? ` • ${(p.segments ?? []).join(", ")}` : ""}
                          {!p.active ? " • inativo" : ""}
                        </p>
                      </div>
                      <Check className={cn("h-4 w-4 shrink-0", on ? "text-primary" : "text-transparent")} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {step === 7 && !isSupport && draft.operation_mode !== "venda_direta" && (
        <div className="space-y-4">
          <InfoBox icon={Package} title="Cada produto precisa de contexto">
            <p>
              Descreva o produto e, principalmente, <strong>quando ele deve ser oferecido</strong>. É
              assim que o agente escolhe a oferta certa para cada lead.
            </p>
          </InfoBox>
          {draft.knowledge.products_list.map((p, i) => (
            <div key={i} className="rounded-2xl border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <SectionTitle icon={Package} title={`Produto ${i + 1}`} />
                {draft.knowledge.products_list.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      patch("knowledge", {
                        products_list: draft.knowledge.products_list.filter((_, idx) => idx !== i),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <IconLabel icon={Tag}>Nome</IconLabel>
                  <IconInput
                    icon={Tag}
                    value={p.name}
                    onChange={(e) => updateProduct(i, "name", e.target.value)}
                    placeholder="Ex.: Gestão de tráfego"
                  />
                </div>
                <div className="space-y-1.5">
                  <IconLabel icon={DollarSign}>Preço / ticket</IconLabel>
                  <IconInput
                    icon={DollarSign}
                    value={p.price}
                    onChange={(e) => updateProduct(i, "price", e.target.value)}
                    placeholder="Ex.: R$ 1.500/mês"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <IconLabel icon={FileText}>O que é e o que resolve</IconLabel>
                <Textarea
                  rows={2}
                  value={p.description}
                  onChange={(e) => updateProduct(i, "description", e.target.value)}
                  placeholder="Explique de forma simples o que entrega"
                />
              </div>
              <div className="space-y-1.5">
                <IconLabel icon={Lightbulb}>Quando oferecer</IconLabel>
                <Textarea
                  rows={2}
                  value={p.when_to_offer}
                  onChange={(e) => updateProduct(i, "when_to_offer", e.target.value)}
                  placeholder="Ex.: quando o lead diz que não tem clientes suficientes"
                />
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() =>
              patch("knowledge", {
                products_list: [
                  ...draft.knowledge.products_list,
                  { name: "", description: "", when_to_offer: "", price: "" },
                ],
              })
            }
          >
            <Plus className="h-4 w-4 mr-2" /> Adicionar produto
          </Button>
          {!productsValid && (
            <p className="text-xs text-muted-foreground text-center">
              Todos os campos de produto são obrigatórios (exceto preço).
            </p>
          )}
        </div>
      )}

      {/* 8 - Materiais */}
      {(step === 8 || (isSupport && step === 7)) && (
        <div className="space-y-5">
          {(!isSupport || step === 7) && <div className="space-y-3">
            <SectionTitle
              icon={MessagesSquare}
              title={isSupport ? "Perguntas e respostas (opcional)" : "Perguntas frequentes"}
              hint="Escreva a pergunta possível e a resposta oficial. A IA usa isso para responder sem inventar."
            />
            {draft.knowledge.faq_list.map((f, i) => (
              <div key={i} className="rounded-xl border border-border bg-card p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <IconInput
                    icon={HelpCircle}
                    className="flex-1"
                    value={f.question}
                    onChange={(e) => updateFaq(i, "question", e.target.value)}
                    placeholder={isSupport ? "Ex.: quais documentos a empresa precisa para abrir um sinistro?" : "Pergunta do lead. Ex.: vocês atendem em todo o Brasil?"}
                  />
                  {draft.knowledge.faq_list.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        patch("knowledge", {
                          faq_list: draft.knowledge.faq_list.filter((_, idx) => idx !== i),
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <Textarea
                  rows={2}
                  value={f.answer}
                  onChange={(e) => updateFaq(i, "answer", e.target.value)}
                  placeholder="Resposta oficial do agente"
                />
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() =>
                patch("knowledge", {
                  faq_list: [...draft.knowledge.faq_list, { question: "", answer: "" }],
                })
              }
            >
              <Plus className="h-4 w-4 mr-2" /> Adicionar pergunta
            </Button>
          </div>}
          {(step === 8) && <>
          {[
            { key: "policies", label: "Políticas", icon: ShieldCheck, ph: "Garantia, cancelamento, prazos" },
            { key: "cases", label: "Cases e provas sociais", icon: TrendingUp, ph: "Resultados de clientes" },
            { key: "competitors", label: "Concorrentes", icon: Columns3, ph: "Como se comparar" },
          ].filter((f) => !isSupport || f.key === "policies").map((f) => (
            <div key={f.key} className="space-y-1.5">
              <IconLabel icon={f.icon}>{f.label}</IconLabel>
              <Textarea
                rows={3}
                value={(draft.knowledge as any)[f.key]}
                onChange={(e) => patch("knowledge", { [f.key]: e.target.value } as any)}
                placeholder={f.ph}
              />
            </div>
          ))}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <IconLabel icon={Globe}>Site</IconLabel>
              <IconInput
                icon={Globe}
                value={draft.knowledge.site}
                onChange={(e) => patch("knowledge", { site: e.target.value })}
                placeholder="https://"
              />
            </div>
            <div className="space-y-1.5">
              <IconLabel icon={Instagram}>Instagram</IconLabel>
              <IconInput
                icon={Instagram}
                value={draft.knowledge.instagram}
                onChange={(e) => patch("knowledge", { instagram: e.target.value })}
                placeholder="@empresa"
              />
            </div>
          </div>

          <div className="space-y-3">
            <SectionTitle icon={Link2} title="Links de apoio" hint="Informe o link e quando usá-lo." />
            {draft.knowledge.links_list.map((l, i) => (
              <div key={i} className="rounded-xl border border-border bg-card p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <IconInput
                    icon={Link2}
                    className="flex-1"
                    value={l.url}
                    onChange={(e) => updateLink(i, "url", e.target.value)}
                    placeholder="https://..."
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      patch("knowledge", {
                        links_list: draft.knowledge.links_list.filter((_, idx) => idx !== i),
                      })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <IconInput
                  icon={Lightbulb}
                  value={l.when_to_use}
                  onChange={(e) => updateLink(i, "when_to_use", e.target.value)}
                  placeholder="Quando usar esse link"
                />
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() =>
                patch("knowledge", {
                  links_list: [...draft.knowledge.links_list, { url: "", when_to_use: "" }],
                })
              }
            >
              <Plus className="h-4 w-4 mr-2" /> Adicionar link
            </Button>
          </div>
          </>}
        </div>
      )}

      {/* 9 - Encerramento */}
      {step === 9 && (
        <>
          <div className="space-y-3">
            <SectionTitle icon={Flag} title="Critério de sucesso" hint="Definido pelo objetivo do agente." />
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex items-center gap-3">
              <span className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Lock className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {SDR_SUCCESS_BY_OBJECTIVE[draft.objective as SdrObjective]}
                </p>
                <p className="text-xs text-muted-foreground">
                  Para alterar, mude o objetivo na primeira etapa.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={Ban}
              title="Quando parar"
              hint="Situações em que o agente encerra a abordagem e para de enviar mensagens."
            />
            <CardMultiSelect
              values={draft.closing.stop_criteria}
              onToggle={(id) =>
                patch("closing", { stop_criteria: toggleArray(draft.closing.stop_criteria, id) })
              }
              options={SDR_STOP_OPTIONS}
            />
            {draft.closing.stop_criteria.includes("sem_resposta") && (
              <div className="space-y-1.5">
                <IconLabel icon={Hourglass}>Parar após quantas horas sem resposta?</IconLabel>
                <IconInput
                  icon={Hourglass}
                  type="number"
                  min={1}
                  suffix="h"
                  value={draft.closing.stop_no_reply_hours}
                  onChange={(e) =>
                    patch("closing", { stop_no_reply_hours: Number(e.target.value) })
                  }
                />
              </div>
            )}
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={Repeat}
              title="Modo de follow-up"
              hint="Como o agente retoma o contato quando o lead some no meio da conversa."
            />
            <CardSelect
              cols={2}
              value={draft.closing.followup_mode}
              onChange={(v) => patch("closing", { followup_mode: v as any })}
              options={[
                {
                  id: "inteligente",
                  label: "Inteligente",
                  hint: "A IA escreve e decide o melhor momento",
                },
                { id: "manual", label: "Manual", hint: "Você define intervalos e templates" },
              ]}
            />
            {draft.closing.followup_mode === "inteligente" ? (
              <>
                <InfoBox icon={Brain} title="Como funciona o follow-up inteligente">
                  <p>
                    A IA escolhe o intervalo dentro da faixa configurada, varia o horário para parecer
                    humano e envia sempre dentro do horário de atendimento.
                  </p>
                  <p>As mensagens são criadas por ela conforme o contexto da conversa.</p>
                </InfoBox>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <IconLabel icon={Hourglass}>Intervalo mínimo</IconLabel>
                    <IconInput
                      icon={Hourglass}
                      type="number"
                      min={1}
                      suffix="h"
                      value={draft.closing.followup_min_hours}
                      onChange={(e) =>
                        patch("closing", { followup_min_hours: Number(e.target.value) })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <IconLabel icon={Hourglass}>Intervalo máximo</IconLabel>
                    <IconInput
                      icon={Hourglass}
                      type="number"
                      min={1}
                      suffix="h"
                      value={draft.closing.followup_max_hours}
                      onChange={(e) =>
                        patch("closing", { followup_max_hours: Number(e.target.value) })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <IconLabel icon={Repeat}>Máximo de follow-ups</IconLabel>
                    <IconInput
                      icon={Repeat}
                      type="number"
                      min={0}
                      max={10}
                      value={draft.closing.followup_max}
                      onChange={(e) => patch("closing", { followup_max: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <IconLabel icon={Repeat}>Máximo de follow-ups</IconLabel>
                    <IconInput
                      icon={Repeat}
                      type="number"
                      min={0}
                      max={10}
                      value={draft.closing.followup_max}
                      onChange={(e) => patch("closing", { followup_max: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <IconLabel icon={Hourglass}>Intervalo entre eles</IconLabel>
                    <IconInput
                      icon={Hourglass}
                      type="number"
                      min={1}
                      suffix="h"
                      value={draft.closing.followup_interval_hours}
                      onChange={(e) =>
                        patch("closing", { followup_interval_hours: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <IconLabel icon={FileText}>Templates aprovados da Meta</IconLabel>
                  {templates.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Nenhum template encontrado. Cadastre em Meta → Templates.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {templates.map((t) => {
                        const on = draft.closing.followup_templates.includes(t.id);
                        return (
                          <label
                            key={t.id}
                            className={cn(
                              "flex items-start gap-3 rounded-xl border bg-card p-3 cursor-pointer transition-all",
                              on
                                ? "border-primary ring-2 ring-primary/20"
                                : "border-border hover:border-primary/40"
                            )}
                          >
                            <Checkbox
                              checked={on}
                              onCheckedChange={() =>
                                patch("closing", {
                                  followup_templates: toggleArray(
                                    draft.closing.followup_templates,
                                    t.id
                                  ),
                                })
                              }
                            />
                            <span className="min-w-0">
                              <span className="block text-sm font-medium text-foreground">
                                {t.name}
                              </span>
                              <span className="block text-xs text-muted-foreground line-clamp-2">
                                {t.body}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={BellRing}
              title={isSupport ? "Avisar equipe ao encerrar" : "Avisar vendedor ao encerrar"}
              hint="Opcional. Quem for marcado recebe um e-mail com o resumo da conversa e o próximo passo."
            />
            <SellersCombobox
              members={members}
              selected={draft.closing.notify_sellers}
              onToggle={(seller) =>
                patch("closing", {
                  notify_sellers: draft.closing.notify_sellers.some((x) => x.email === seller.email)
                    ? draft.closing.notify_sellers.filter((x) => x.email !== seller.email)
                    : [...draft.closing.notify_sellers, seller],
                })
              }
            />
          </div>

          <div className="space-y-3">
            <SectionTitle
              icon={Archive}
              title="O que fazer com o lead"
              hint="Pode combinar arquivar e mover no pipeline."
            />
            <CardMultiSelect
              cols={2}
              values={draft.closing.after_limit_actions}
              onToggle={(id) =>
                patch("closing", {
                  after_limit_actions: toggleArray(draft.closing.after_limit_actions, id),
                })
              }
              options={[
                { id: "arquivar", label: "Arquivar", hint: "Some da lista ativa" },
                { id: "mover_pipeline", label: "Mover no pipeline", hint: "Escolha a coluna" },
              ]}
            />
            {draft.closing.after_limit_actions.includes("mover_pipeline") && (
              <div className="space-y-1.5">
                <IconLabel icon={Columns3}>Coluna de destino</IconLabel>
                {stages.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhuma coluna encontrada no CRM.</p>
                ) : (
                  <StageSelect
                    stages={stages}
                    allowClear={false}
                    placeholder="Selecionar coluna de destino..."
                    value={draft.closing.after_limit_stage_id}
                    onChange={(id) => patch("closing", { after_limit_stage_id: id })}
                  />
                )}
              </div>
            )}

          </div>
        </>
      )}

      {/* 10 - Situações */}
      {step === 10 && (
        <div className="space-y-6">
          {(isSupport ? SUPPORT_SITUATIONS : SDR_SITUATIONS).map((s) => (
            <div key={s.id} className="space-y-3">
              <SectionTitle icon={iconFor(s.options[0].id)} title={s.label} />
              <CardSelect
                value={draft.situations[s.id] ?? s.options[0].id}
                onChange={(v) => set("situations", { ...draft.situations, [s.id]: v })}
                options={s.options}
              />
            </div>
          ))}
          {!isSupport && <InfoBox icon={Lock} title="Regra fixa de preço e conclusão do objetivo">
            <p>
              Com "Nunca falar preço sem marcar reunião" ativo, o agente nunca informa valores: ele
              conduz para a agenda e, quando a reunião é confirmada, o objetivo é concluído.
            </p>
            <p>
              Conversa com objetivo concluído sai do agente e passa para o time humano. Ele só volta a
              atuar em conversas encerradas sem sucesso, quando a reativação estiver ativa.
            </p>
          </InfoBox>}

        </div>
      )}

      {/* 11 - Inteligência */}
      {step === 11 && (
        <SDRIntelligenceStep
          model={draft.ai.model}
          onModelChange={(m) => patch("ai", { model: m })}
          onConnectedChange={setAiKeyConnected}
        />
      )}

      {/* 12 - Revisão */}
      {step === 12 && (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="flex items-center gap-4 p-5 border-b border-border bg-muted/30">
            <span className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Bot className="h-6 w-6" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-semibold text-foreground truncate">
                {draft.name || "Agente sem nome"}
              </p>
              <p className="text-sm text-muted-foreground">
                {(isSupport ? draft.objective_custom : SDR_OBJECTIVE_LABEL(draft.objective))} · tom {draft.personality.tone} · GPT (
                {draft.ai.model})
              </p>
            </div>
            <Badge variant="secondary" className="ml-auto gap-1 hidden sm:flex">
              <CheckCircle2 className="h-3 w-3" /> Pronto para ativar
            </Badge>
          </div>

          <div className="p-5 space-y-5">
            {[
              {
                title: "Objetivo e sucesso",
                icon: Target,
                rows: [
                  { label: "Objetivo", value: (isSupport ? draft.objective_custom : SDR_OBJECTIVE_LABEL(draft.objective)) },
                  {
                    label: "Critério de sucesso",
                    value: SDR_SUCCESS_BY_OBJECTIVE[draft.objective as SdrObjective],
                  },
                ],
              },
              {
                title: "Onde atua",
                icon: Phone,
                rows: [
                  {
                    label: "Números",
                    value:
                      draft.whatsapp_number_ids
                        .map(
                          (id) =>
                            numbers.find((n) => n.id === id)?.nickname ||
                            numbers.find((n) => n.id === id)?.display_phone_number ||
                            "Número"
                        )
                        .join(", ") || "Nenhum número",
                  },
                  {
                    label: "Horário",
                    value:
                      draft.schedule.mode === "always"
                        ? "Sempre ativo (24h)"
                        : `${draft.schedule.days
                            .map((d) => SDR_WEEKDAYS.find((w) => w.id === d)?.label)
                            .filter(Boolean)
                            .join(", ")} · ${draft.schedule.start}h às ${draft.schedule.end}h`,
                  },
                ],
              },
              {
                title: "Ativação e ritmo",
                icon: Zap,
                rows: [
                  {
                    label: "Gatilhos",
                    value:
                      draft.triggers.activation
                        .map((a) => SDR_ACTIVATION_TRIGGERS.find((t) => t.id === a)?.label)
                        .filter(Boolean)
                        .join(", ") || "Não definido",
                  },
                  {
                    label: "Tempo de resposta",
                    value:
                      draft.triggers.reply_delay === "custom"
                        ? `${draft.triggers.reply_delay_custom_seconds} segundos`
                        : SDR_REPLY_DELAY_OPTIONS.find((o) => o.id === draft.triggers.reply_delay)
                            ?.label || "Não definido",
                  },
                ],
              },
              {
                title: "Estratégia",
                icon: Brain,
                rows: [
                  {
                    label: "Insistência",
                    value:
                      SDR_INSISTENCE_OPTIONS.find((o) => o.id === draft.strategy.insistence)?.label ||
                      "Não definido",
                  },
                  {
                    label: "Objeções",
                    value:
                      SDR_OBJECTION_OPTIONS.find((o) => o.id === draft.strategy.on_objection)?.label ||
                      "Não definido",
                  },
                  {
                    label: isSupport ? "Responsável pelo atendimento" : "Vendedor no handoff",
                    value:
                      draft.strategy.handoff_sellers.map((v) => v.name || v.email).join(", ") ||
                      "Não aplicável",
                  },
                ],
              },
              {
                title: "Conhecimento",
                icon: BookOpen,
                rows: [
                  { label: "Empresa", value: draft.knowledge.company || "Não informado" },
                  ...(!isSupport ? [{
                    label: "Produtos",
                    value:
                      draft.knowledge.products_list
                        .filter((pr) => pr.name)
                        .map((pr) => pr.name)
                        .join(", ") || "Nenhum produto",
                  }] : []),
                  {
                    label: "FAQ",
                    value: `${draft.knowledge.faq_list.filter((f) => f.question && f.answer).length} pergunta(s) cadastrada(s)`,
                  },
                ],
              },
              {
                title: "Encerramento",
                icon: Flag,
                rows: [
                  {
                    label: "Follow-up",
                    value: `${draft.closing.followup_mode === "inteligente" ? "Inteligente" : "Manual"} · até ${draft.closing.followup_max} tentativa(s)`,
                  },
                  {
                    label: isSupport ? "Avisar equipe" : "Avisar vendedor",
                    value:
                      draft.closing.notify_sellers.map((v) => v.name || v.email).join(", ") ||
                      "Ninguém selecionado",
                  },
                  {
                    label: "Ao encerrar",
                    value:
                      draft.closing.after_limit_actions
                        .map((a) =>
                          a === "arquivar"
                            ? "Arquivar lead"
                            : `Mover para ${stages.find((st) => st.id === draft.closing.after_limit_stage_id)?.name || "pipeline"}`
                        )
                        .join(" + ") || "Não definido",
                  },
                ],
              },
            ].map((block) => (
              <div key={block.title} className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <block.icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <p className="text-sm font-semibold text-foreground">{block.title}</p>
                </div>
                <div className="rounded-xl border border-border divide-y divide-border">
                  {block.rows.map((row) => (
                    <div
                      key={row.label}
                      className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 px-4 py-3"
                    >
                      <p className="text-xs uppercase tracking-wide text-muted-foreground sm:w-44 shrink-0">
                        {row.label}
                      </p>
                      <p className="text-sm text-foreground break-words">{row.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const isPage = variant === "page";

  const footer = isPage ? (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-5 pb-12 sm:pb-0">
      <Button
        variant="ghost"
        onClick={() => (step === 1 ? onClose() : setStep(step - 1))}
        disabled={saving}
        className="text-muted-foreground hover:text-foreground"
      >
        {step === 1 ? "Cancelar" : "Voltar"}
      </Button>
      <div className="flex items-center gap-2 min-w-0">
        {!editing && (
          <Button variant="outline" onClick={handleSaveDraft} disabled={saving} className="h-11 gap-2 px-3 sm:px-4">
            <Save className="h-4 w-4" />
            Salvar rascunho
          </Button>
        )}
      {step < STEPS.length ? (
        <Button onClick={() => setStep(step + 1)} disabled={!canProceed} className="px-3 sm:px-8 h-11">
          Continuar
          <ArrowRight className="h-4 w-4 ml-2" />
        </Button>
      ) : (
        <Button onClick={handleSave} disabled={saving} className="px-3 sm:px-8 h-11">
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : editing ? (
            "Salvar alterações"
          ) : (
            "Criar agente"
          )}
        </Button>
      )}
      </div>
    </div>
  ) : (
    <div className="flex items-center justify-between pt-2 border-t border-border">
      <Button
        variant="ghost"
        onClick={() => (step === 1 ? onClose() : setStep(step - 1))}
        disabled={saving}
        className="gap-1"
      >
        <ChevronLeft size={16} />
        {step === 1 ? "Cancelar" : "Voltar"}
      </Button>
      {step < STEPS.length ? (
        <Button onClick={() => setStep(step + 1)} disabled={!canProceed} className="gap-1">
          Continuar <ChevronRight size={16} />
        </Button>
      ) : (
        <Button onClick={handleSave} disabled={saving} className="gap-1">
          {saving ? "Salvando..." : editing ? "Salvar alterações" : "Criar agente"}
        </Button>
      )}
    </div>
  );

  const catalogDialog = (
    <SDRProductCatalog
      open={catalogOpen}
      onClose={() => {
        setCatalogOpen(false);
        reloadCatalog();
      }}
    />
  );

  if (!kindChosen && !editing) {
    return (
      <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Criar agente de IA</DialogTitle>
            <DialogDescription>Qual será a função do seu agente?</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              { kind: "comercial", title: "Agente Comercial", icon: Handshake, description: "Atua como vendedor, SDR e closer: qualifica oportunidades, apresenta soluções e conduz negociações." },
              { kind: "suporte", title: "Agente de Suporte", icon: MessagesSquare, description: "Atua como consultor e suporte: esclarece dúvidas, identifica problemas e orienta solicitações, incluindo sinistros empresariais." },
            ] as const).map(({ kind, title, icon: Icon, description }) => (
              <Button key={kind} variant="outline" className="h-auto min-h-52 flex-col items-start gap-4 whitespace-normal rounded-lg p-6 text-left"
                onClick={() => {
                  setDraft((current) => {
                    const next = createAgentDraft(kind);
                    return { ...next, knowledge: { ...next.knowledge,
                      company: current.knowledge.company, niche: current.knowledge.niche,
                      audience: current.knowledge.audience, differentials: current.knowledge.differentials,
                      ...(kind === "comercial" ? { products: current.knowledge.products, products_list: current.knowledge.products_list } : {}),
                    } };
                  });
                  setKindChosen(true);
                }}>
                <Icon className="h-8 w-8 text-primary" />
                <span className="text-base font-semibold">{title}</span>
                <span className="text-sm font-normal leading-relaxed text-muted-foreground">{description}</span>
                <span className="flex items-center gap-2 text-sm text-primary">Selecionar <ArrowRight className="h-4 w-4" /></span>
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (isPage) {
    return (
      <>
        <OnboardingShell
          step={step}
          total={STEPS.length}
          stepKey={`sdr-step-${step}`}
          headline={stepDef.headline}
          subtitle={stepDef.subtitle}
          footer={footer}
        >
          {body}
        </OnboardingShell>
        {catalogDialog}
      </>
    );
  }

  return (
    <>
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="flex items-center gap-2 font-semibold">
              <span className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
                <StepIcon className="text-primary" size={18} />
              </span>
              <span className="flex flex-col items-start">
                <span className="text-base">{stepDef.title}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Etapa {step} de {STEPS.length}
                </span>
              </span>
            </DialogTitle>
            <Badge variant="secondary" className="gap-1">
              <Bot size={12} /> Agentes de IA
            </Badge>
          </div>
          <div className="flex gap-1 mt-4">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors",
                  i < step ? "bg-primary" : "bg-muted"
                )}
              />
            ))}
          </div>
        </DialogHeader>
        {body}
        {footer}
      </DialogContent>
    </Dialog>
    {catalogDialog}
    </>
  );
}
