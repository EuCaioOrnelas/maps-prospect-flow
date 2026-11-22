import { useEffect, useRef, useState } from "react";
import { Download, FileJson, Loader2, Upload, AlertTriangle, CheckCircle2, X } from "lucide-react";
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
  const [fileSize, setFileSize] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reading = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const exporting = !!flowId;
  useEffect(() => {
    const version = ++reading.current;
    setData(null); setName(""); setFilename(""); setFileSize(0); setDragging(false); dragDepth.current = 0; setError(""); setBusy(false);
    if (!open || !flowId) return;
    setBusy(true);
    exportSavedFlow(flowId).then((result) => { if (reading.current === version) { setData(result); setName(result.flow.name); } })
      .catch((e: unknown) => { if (reading.current === version) setError(e instanceof Error ? e.message : "Não foi possível exportar."); })
      .finally(() => { if (reading.current === version) setBusy(false); });
    return () => { reading.current++; };
  }, [open, flowId]);

  async function selectFile(file?: File) {
    if (!file || busy) return;
    const version = ++reading.current;
    setBusy(true); setError(""); setData(null); setName(""); setFilename(file.name); setFileSize(file.size);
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
      {!exporting && <div className="space-y-3">
        <Label htmlFor="flow-import-file">Arquivo do fluxo · JSON · até 10 MB</Label>
        <input ref={fileInput} id="flow-import-file" type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} disabled={busy} onChange={(e) => { void selectFile(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}
          onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); if (!busy && e.dataTransfer.types.includes("Files")) { dragDepth.current++; setDragging(true); } }}
          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = busy ? "none" : "copy"; }}
          onDragLeave={(e) => { e.preventDefault(); e.stopPropagation(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
          onDrop={(e) => {
            e.preventDefault(); e.stopPropagation(); dragDepth.current = 0; setDragging(false);
            if (busy) return;
            const files = e.dataTransfer.files;
            if (files.length > 1) { setError("Selecione apenas um arquivo de fluxo por vez."); return; }
            if (files.length === 1) void selectFile(files[0]);
          }}
          className={`flex w-full min-h-[164px] flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed ${dragging ? "border-primary bg-primary/10" : "border-border bg-muted/30 hover:border-primary/60 hover:bg-muted/50"} ${busy ? "opacity-60" : ""}`}>
          <Upload className="h-7 w-7 text-primary" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">{dragging ? "Solte o arquivo aqui" : filename ? "Solte outro arquivo ou clique aqui" : "Arraste seu arquivo de fluxo aqui ou clique aqui"}</p>
          <span className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium shadow-sm"><FileJson className="h-4 w-4" />{filename ? "Trocar arquivo" : "Selecionar arquivo"}</span>
          <span className="text-xs text-muted-foreground">Você também pode clicar nesta área para escolher o arquivo</span>
        </button>
        {filename && <div className="flex items-center gap-3 rounded-lg border border-border p-3" aria-live="polite">
          {data ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" /> : <FileJson className="h-5 w-5 shrink-0 text-muted-foreground" />}
          <div className="min-w-0 flex-1"><p className="break-all text-sm font-medium">{filename}</p><p className="text-xs text-muted-foreground">{fileSize < 1024 * 1024 ? `${Math.max(1, Math.ceil(fileSize / 1024))} KB` : `${(fileSize / (1024 * 1024)).toFixed(1)} MB`}{data ? " · Arquivo validado" : ""}</p></div>
          <Button variant="ghost" size="icon" disabled={busy} aria-label="Remover arquivo selecionado" onClick={() => { reading.current++; setData(null); setFilename(""); setFileSize(0); setName(""); setError(""); }}><X className="h-4 w-4" /></Button>
        </div>}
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