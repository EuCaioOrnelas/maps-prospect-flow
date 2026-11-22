import { useEffect, useRef, useState } from "react";
import { Download, FileJson, Loader2, Upload, AlertTriangle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { downloadFlowFile, exportSavedFlow, FLOW_FILE_MAX_BYTES, importFlowPackage, parseFlowFile, type FlowPackage } from "@/lib/flowTransfer";
import { toast } from "sonner";

type Props = { open: boolean; flowId?: string; onOpenChange: (open: boolean) => void };
export function FlowTransferDialog({ open, flowId, onOpenChange }: Props) {
  const { user, accountOwnerId } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [data, setData] = useState<FlowPackage | null>(null);
  const [name, setName] = useState("");
  const [filename, setFilename] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reading = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const exporting = !!flowId;
  useEffect(() => {
    const version = ++reading.current;
    setData(null); setName(""); setFilename(""); setError(""); setBusy(false);
    if (!open || !flowId) return;
    setBusy(true);
    exportSavedFlow(flowId).then((result) => { if (reading.current === version) { setData(result); setName(result.flow.name); } })
      .catch((e: unknown) => { if (reading.current === version) setError(e instanceof Error ? e.message : "Não foi possível exportar."); })
      .finally(() => { if (reading.current === version) setBusy(false); });
    return () => { reading.current++; };
  }, [open, flowId]);

  async function selectFile(file?: File) {
    if (!file) return;
    const version = ++reading.current;
    setBusy(true); setError(""); setData(null); setFilename(file.name);
    try {
      if (file.size > FLOW_FILE_MAX_BYTES) throw new Error("O arquivo deve ter até 10 MB.");
      const parsed = parseFlowFile(await file.text());
      if (version !== reading.current) return;
      setData(parsed); setName(`${parsed.flow.name.slice(0, 187)} (importado)`);
    } catch (e) { if (version === reading.current) setError(e instanceof Error ? e.message : "Não foi possível ler o arquivo."); }
    finally { if (version === reading.current) setBusy(false); }
  }
  async function confirmImport() {
    if (!data || !user || busy) return;
    setBusy(true); setError("");
    try {
      const id = await importFlowPackage(data, name, user.id, accountOwnerId || user.id);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["wa-automation-flows"] }), queryClient.invalidateQueries({ queryKey: ["chatweb-list"] })]);
      toast.success("Fluxo importado como rascunho na sua conta.");
      onOpenChange(false); navigate(`/fluxos/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível importar.");
      queryClient.invalidateQueries({ queryKey: ["wa-automation-flows"] });
    } finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={(value) => { if (!busy) onOpenChange(value); }}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto bg-background sm:max-w-lg" onInteractOutside={(e) => { if (busy) e.preventDefault(); }} onEscapeKeyDown={(e) => { if (busy) e.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><FileJson className="h-5 w-5 text-primary" />{exporting ? "Exportar fluxo salvo" : "Importar fluxo"}</DialogTitle>
        <DialogDescription>{exporting ? "Arquivo portátil com a última versão salva do fluxo." : "Selecione um arquivo exportado pela Wiize. Uma nova cópia será criada na sua conta."}</DialogDescription>
      </DialogHeader>
      {!exporting && <div className="space-y-2">
        <Label htmlFor="flow-import-file">Arquivo do fluxo · JSON · até 10 MB</Label>
        <input ref={fileInput} id="flow-import-file" type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} disabled={busy} onChange={(e) => { void selectFile(e.target.files?.[0]); e.target.value = ""; }} />
        <Button variant="outline" disabled={busy} className="w-full justify-start gap-2" onClick={() => fileInput.current?.click()}><Upload className="h-4 w-4" />{filename ? "Trocar arquivo" : "Selecionar arquivo"}</Button>
        {filename && <p className="text-xs text-muted-foreground break-all">{filename}</p>}
      </div>}
      {busy && <div role="status" className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{exporting ? "Preparando arquivo..." : data ? "Criando sua cópia..." : "Validando arquivo..."}</div>}
      {error && <p role="alert" className="text-sm text-destructive break-words">{error}</p>}
      {data && <div className="space-y-4">
        {exporting ? <p className="font-medium break-words">{data.flow.name}</p> : <div className="space-y-2"><Label htmlFor="import-flow-name">Nome da nova cópia</Label><Input id="import-flow-name" maxLength={200} value={name} disabled={busy} onChange={(e) => setName(e.target.value)} /></div>}
        {data.flow.description && <p className="text-sm text-muted-foreground break-words">{data.flow.description}</p>}
        <dl className="grid grid-cols-3 gap-3 border-y border-border py-3 text-sm">
          <div><dt className="text-muted-foreground">Blocos</dt><dd className="font-semibold">{data.nodes.length}</dd></div>
          <div><dt className="text-muted-foreground">Caminhos</dt><dd className="font-semibold">{data.edges.length}</dd></div>
          <div><dt className="text-muted-foreground">Canal</dt><dd className="font-semibold">{data.flow.settings.channel === "instagram" ? "Instagram" : data.flow.settings.channel === "chatweb" ? "ChatWeb" : "WhatsApp"}</dd></div>
        </dl>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p className="flex items-center gap-2 font-medium text-foreground"><AlertTriangle className="h-4 w-4 shrink-0" />Revisão antes de ativar</p>
          <p>Mensagens, posições, caminhos e regras são preservados. Números, agentes, credenciais, equipe, campanhas, etapas do CRM e contas Google precisam ser selecionados novamente.</p>
          <p>Mídias públicas continuam por link, sem incluir os arquivos. Mídias privadas e acessos protegidos não são transferidos. Confira também templates da Meta e destinos externos.</p>
          {data.chatweb && <p>O ChatWeb mantém a aparência e as mensagens, mas recebe um novo endereço e fica desativado. A foto privada deve ser adicionada novamente.</p>}
          <p>Nenhum histórico ou contato é copiado. A importação não substitui fluxos existentes e nunca ativa envios.</p>
        </div>
      </div>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancelar</Button>
        {exporting ? <Button disabled={!data || busy} onClick={() => { if (data) void downloadFlowFile(data).catch(() => setError("Não foi possível baixar o arquivo. Tente novamente.")); }}><Download className="h-4 w-4 mr-2" />Baixar arquivo</Button>
          : <Button disabled={!data || busy || !name.trim() || !user} onClick={() => { void confirmImport(); }}><Upload className="h-4 w-4 mr-2" />Importar como rascunho</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}