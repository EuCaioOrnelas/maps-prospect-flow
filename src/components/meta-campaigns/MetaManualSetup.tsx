import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  CheckCircle2,
  ExternalLink,
  Shield,
  Loader2,
  Info,
  MessageSquare,
  AlertTriangle,
  KeyRound,
  Hash,
  Phone,
  Clock,
} from "lucide-react";
import type { WabaConnection } from "@/pages/MetaCampaigns";
import { useAccountMembers } from "@/hooks/useAccountMembers";
import { ResponsiblesPicker } from "@/components/meta/ResponsiblesPicker";
import { useWabaResponsibles } from "@/hooks/useWabaResponsibles";
import { startChatBackup } from "@/hooks/useChatBackup";

interface MetaManualSetupProps {
  onConnectionSaved: (connection: WabaConnection | null) => void;
  isAddingExtra?: boolean;
  embedded?: boolean;
}


export const MetaManualSetup = ({ onConnectionSaved, isAddingExtra, embedded }: MetaManualSetupProps) => {
  const { user, accountOwnerId } = useAuth();
  const { toast } = useToast();
  const { members } = useAccountMembers();
  const { assignmentByUser, setNumberResponsibles } = useWabaResponsibles();

  // Draft persistido por usuário para não perder dados ao sair/voltar da página
  const draftKey = user ? `meta-manual-setup-draft:${user.id}:${isAddingExtra ? "extra" : "primary"}` : null;
  const hydratedRef = useRef(false);

  const [accessToken, setAccessToken] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [nickname, setNickname] = useState("");
  const [responsibleUserIds, setResponsibleUserIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);


  // Hidratar do localStorage uma vez quando o user estiver disponível
  useEffect(() => {
    if (!draftKey || hydratedRef.current) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft.accessToken) setAccessToken(draft.accessToken);
        if (draft.wabaId) setWabaId(draft.wabaId);
        if (draft.phoneNumberId) setPhoneNumberId(draft.phoneNumberId);
        if (draft.nickname) setNickname(draft.nickname);
      }
    } catch {
      // ignore parse errors
    }
    hydratedRef.current = true;
  }, [draftKey]);

  // Salvar draft a cada alteração (após hidratação)
  useEffect(() => {
    if (!draftKey || !hydratedRef.current) return;
    const payload = { accessToken, wabaId, phoneNumberId, nickname };
    const isEmpty = !accessToken && !wabaId && !phoneNumberId && !nickname;
    try {
      if (isEmpty) {
        localStorage.removeItem(draftKey);
      } else {
        localStorage.setItem(draftKey, JSON.stringify(payload));
      }
    } catch {
      // ignore quota errors
    }
  }, [draftKey, accessToken, wabaId, phoneNumberId, nickname]);

  const clearDraft = () => {
    if (draftKey) {
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
    }
  };

  const copyToClipboard = (value: string, label: string) => {
    navigator.clipboard.writeText(value);
    toast({ title: `${label} copiado!` });
  };

  const handleSave = async () => {
    if (!user) return;

    const cleanToken = accessToken.trim();
    const cleanWaba = cleanPhoneId(wabaId);
    const cleanPhone = cleanPhoneId(phoneNumberId);

    if (!cleanToken || !cleanWaba || !cleanPhone) {
      setError("Preencha Access Token, WABA ID e Phone Number ID.");
      return;
    }

    if (responsibleUserIds.length === 0) {
      setError("Adicione ao menos um responsável por este número.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const ownerId = accountOwnerId || user.id;
      const responsibleId = responsibleUserIds[0] ?? null;
      const { data, error: functionError } = await supabase.functions.invoke("meta-webhook-config", {
        body: {
          action: "connect_manual",
          access_token: cleanToken,
          waba_id: cleanWaba,
          phone_number_id: cleanPhone,
          nickname: nickname.trim() || null,
          responsible_user_id: responsibleId,
        },
      });

      if (functionError) {
        let message = "Não foi possível concluir a conexão agora. Tente novamente.";
        try {
          const payload = await (functionError as any)?.context?.json?.();
          message = payload?.message || payload?.error || message;
        } catch {
          // Mantém a mensagem compreensível quando não há corpo de erro.
        }
        throw new Error(message);
      }
      if (!data?.success || !data.connection) {
        throw new Error(data?.message || "A Meta não conseguiu validar os dados. Confira as informações e tente novamente.");
      }

      const connection = data.connection;
      const displayPhone = connection.display_phone_number || null;
      let responsiblesSaved = true;
      try {
        await setNumberResponsibles(connection.id, responsibleUserIds);
      } catch {
        responsiblesSaved = false;
      }

      const warning = !responsiblesSaved
        ? " O número foi salvo, mas os responsáveis precisam ser revisados na edição do número."
        : data.warning
          ? ` ${data.warning}`
          : "";
      toast({
        title: "Número conectado!",
        description: `${displayPhone || cleanPhone} vinculado. Iniciando importação de contatos do CRM…${warning}`,
      });

      clearDraft();
      const label = nickname.trim() || displayPhone || cleanPhone;
      void startChatBackup({
        connectionId: connection.id,
        ownerUserId: ownerId,
        responsibleUserId: responsibleId,
        connectionLabel: label,
      });

      onConnectionSaved({
        id: connection.id,
        waba_id: connection.waba_id,
        phone_number_id: connection.phone_number_id,
        business_name: connection.business_name,
        display_phone_number: connection.display_phone_number,
        access_token: cleanToken,
        status: connection.status,
        nickname: connection.nickname,
      });
    } catch (err: any) {
      console.error("[MetaManualSetup] Save error:", err);
      const message = err?.message === "Failed to fetch"
        ? "Não foi possível falar com o servidor da Wiize. Verifique sua internet e tente novamente; seus dados continuam preenchidos."
        : err?.message || "Erro ao salvar conexão.";
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={embedded ? "" : "max-w-3xl mx-auto"}>
      <div className={embedded ? "space-y-6" : "glass rounded-2xl p-6 sm:p-8 space-y-6"}>
        {/* Header */}
        {!embedded && (
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
              <MessageSquare size={28} className="text-primary" />
            </div>
            <h2 className="text-2xl font-bold">
              {isAddingExtra ? "Adicionar outro número" : "Conecte sua conta WhatsApp Business"}
            </h2>
            <p className="text-muted-foreground max-w-md mx-auto text-sm">
              Cole abaixo as credenciais geradas no seu Meta Business Suite. Siga o passo a passo se for a primeira vez.
            </p>
          </div>
        )}
        {/* CTA principal: Guia completo em nova aba */}
        <button
          type="button"
          onClick={() => window.open("/meta/guia-conexao", "_blank", "noopener,noreferrer")}
          className="group w-full text-left rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-5 hover:border-primary/50 hover:from-primary/15 transition-all"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary/15 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Info size={22} className="text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-semibold text-base">Não sabe como obter esses dados?</p>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                  Guia completo
                </span>
              </div>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                Tutorial passo a passo das <strong>3 fases</strong> (App, Número, System User) com vídeo,
                prints e troubleshooting. <strong>Abre em nova guia</strong> para você acompanhar enquanto preenche aqui.
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary group-hover:gap-2 transition-all">
                Abrir guia de conexão <ExternalLink size={13} />
              </div>
            </div>
          </div>
        </button>

        {/* Resumo rápido dos 3 dados que serão pedidos */}
        <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5">
          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Você vai precisar de 3 informações:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <MiniHint icon={<KeyRound size={12} />} label="Access Token" detail="permanente, do System User" />
            <MiniHint icon={<Hash size={12} />} label="WABA ID" detail="da Conta WhatsApp Business" />
            <MiniHint icon={<Phone size={12} />} label="Phone Number ID" detail="do número cadastrado" />
          </div>
        </div>


        {/* Form */}
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="access_token" className="flex items-center gap-1.5">
              <KeyRound size={13} /> Access Token <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="access_token"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="EAAN..."
              className="font-mono text-xs min-h-[70px]"
              disabled={saving}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="waba_id" className="flex items-center gap-1.5">
                <Hash size={13} /> WABA ID <span className="text-destructive">*</span>
              </Label>
              <Input
                id="waba_id"
                value={wabaId}
                onChange={(e) => setWabaId(e.target.value)}
                placeholder="123456789012345"
                className="font-mono text-xs"
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone_number_id" className="flex items-center gap-1.5">
                <Phone size={13} /> Phone Number ID <span className="text-destructive">*</span>
              </Label>
              <Input
                id="phone_number_id"
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="987654321098765"
                className="font-mono text-xs"
                disabled={saving}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="nickname">Apelido (opcional)</Label>
            <Input
              id="nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Ex: Atendimento, Vendas..."
              disabled={saving}
            />
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              Responsáveis pelo número <span className="text-destructive">*</span>
            </Label>
            <ResponsiblesPicker
              members={members}
              value={responsibleUserIds}
              onChange={setResponsibleUserIds}
              assignmentByUser={assignmentByUser}
              disabled={saving}
            />
            <p className="text-[11px] text-muted-foreground">
              Um número pode ter vários responsáveis, mas cada colaborador só pode ser responsável por 1 número.
              Ao conectar, importamos os contatos do CRM do responsável principal para o chat.
            </p>
          </div>
        </div>


        {/* Error */}
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-destructive/5 border border-destructive/20">
            <AlertTriangle size={16} className="text-destructive mt-0.5 shrink-0" />
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}


        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Button onClick={handleSave} disabled={saving} size="lg" className="flex-1 gap-2">
            {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
            {saving ? "Validando e salvando..." : "Conectar número"}
          </Button>
          {isAddingExtra && (
            <Button variant="ghost" onClick={() => onConnectionSaved(null)} disabled={saving}>
              Cancelar
            </Button>
          )}
        </div>

        {/* Footer info */}
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/30 border border-border">
          <Shield size={14} className="text-muted-foreground mt-0.5 shrink-0" />
          <p className="text-xs text-muted-foreground">
            Suas credenciais ficam armazenadas com segurança e só são usadas para enviar mensagens em seu nome. Você
            pode revogar o acesso a qualquer momento no Meta Business Suite.
          </p>
        </div>
      </div>
    </div>
  );
};

const cleanPhoneId = (v: string) => v.replace(/\s+/g, "");

const Step = ({
  number,
  icon,
  title,
  description,
}: {
  number: number;
  icon: React.ReactNode;
  title: string;
  description: React.ReactNode;
}) => (
  <div className="flex gap-3">
    <div className="w-7 h-7 rounded-[8px] bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
      <span className="text-xs font-bold text-primary">{number}</span>
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-sm font-semibold flex items-center gap-1.5">
        <span className="text-primary">{icon}</span>
        {title}
      </p>
      <div className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</div>
    </div>
  </div>
);

const ExternalLink_ = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="text-primary hover:underline inline-flex items-center gap-0.5"
  >
    {children}
    <ExternalLink size={9} />
  </a>
);

const MiniHint = ({
  icon,
  label,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  detail: string;
}) => (
  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-background border border-border">
    <div className="w-6 h-6 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
      {icon}
    </div>
    <div className="min-w-0">
      <p className="text-xs font-semibold truncate">{label}</p>
      <p className="text-[10px] text-muted-foreground leading-tight">{detail}</p>
    </div>
  </div>
);


const CopyField = ({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: string;
  onCopy: (v: string, l: string) => void;
}) => (
  <div className="flex items-center gap-2 p-2 rounded-md bg-background border border-border">
    <div className="flex-1 min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="text-xs font-mono truncate">{value}</p>
    </div>
    <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => onCopy(value, label)}>
      Copiar
    </Button>
  </div>
);
