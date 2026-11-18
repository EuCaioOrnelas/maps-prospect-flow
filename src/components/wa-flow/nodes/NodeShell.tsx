import { MoreVertical } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/**
 * Card padrão dos blocos do canvas de Fluxos.
 * Visual: cartão claro, ícone branco sobre fundo sólido colorido,
 * título em negrito, subtítulo discreto e menu à direita.
 */
export function NodeShell({
  icon: Icon,
  iconImg,
  accent = "bg-primary",
  title,
  subtitle,
  placeholder,
  width = "w-60",
  children,
  className,
}: {
  icon?: any;
  iconImg?: string;
  accent?: string;
  title: string;
  subtitle?: string | null;
  placeholder?: string;
  width?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-card border border-border/70 rounded-2xl shadow-[0_6px_20px_-12px_hsl(var(--foreground)/0.35)] relative",
        width,
        className,
      )}
    >
      <div className="flex items-center gap-3 px-3.5 py-3">
        <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", accent)}>
          {iconImg ? (
            <img src={iconImg} alt="" className="w-[18px] h-[18px] object-contain" />
          ) : Icon ? (
            <Icon size={17} className="text-white" />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-foreground leading-tight truncate">{title}</p>
          {subtitle ? (
            <p className="text-[11px] text-muted-foreground leading-tight truncate mt-0.5">{subtitle}</p>
          ) : placeholder ? (
            <p className="text-[11px] text-muted-foreground/60 italic leading-tight mt-0.5">{placeholder}</p>
          ) : null}
        </div>
        <Button
          variant="ghost" size="icon" className="nodrag nopan h-7 w-7 shrink-0 text-muted-foreground"
          aria-label={`Opções de ${title}`} title="Opções do bloco"
          onClick={(event) => {
            event.stopPropagation();
            const node = event.currentTarget.closest('.react-flow__node');
            const bounds = event.currentTarget.getBoundingClientRect();
            node?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: bounds.left, clientY: bounds.bottom }));
          }}
        ><MoreVertical size={15} /></Button>
      </div>
      {children}
    </div>
  );
}
