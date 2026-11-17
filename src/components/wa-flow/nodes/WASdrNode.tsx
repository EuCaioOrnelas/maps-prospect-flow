import { Position, type NodeProps } from "@xyflow/react";
import { Bot } from "lucide-react";
import { FlowHandle } from "./FlowHandle";

export function WASdrNode({ data }: NodeProps) {
  const cfg = (data as { config?: { sdr_name?: string }; label?: string }).config;
  return (
    <div className="w-52 rounded-lg border border-border bg-card">
      <FlowHandle type="target" position={Position.Left} />
      <div className="flex items-center gap-3 p-3">
        <Bot className="h-8 w-8 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-foreground">{String(data.label || "SDR Inteligente")}</p>
          <p className="truncate text-xs text-muted-foreground">{cfg?.sdr_name || "Selecione um SDR"}</p>
        </div>
      </div>
      <FlowHandle type="source" position={Position.Right} />
    </div>
  );
}