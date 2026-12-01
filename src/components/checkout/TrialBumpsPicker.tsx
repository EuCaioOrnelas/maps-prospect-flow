import { Check, Minus, Plus, Sparkles } from "lucide-react";
import { getBumpsForPlan, type OrderBumpId, type OrderBumpSelection } from "@/config/orderBumps";
import { cn } from "@/lib/utils";

interface Props {
  planKey: string;
  value: OrderBumpSelection;
  onChange: (next: OrderBumpSelection) => void;
}

const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Complementos opcionais do teste grátis: R$ 0 agora, valor só após o teste. */
export function TrialBumpsPicker({ planKey, value, onChange }: Props) {
  const bumps = getBumpsForPlan(planKey);
  if (!bumps.length) return null;
  const set = (id: OrderBumpId, q: number) => onChange({ ...value, [id]: Math.max(0, Math.min(10, q)) });

  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5" data-testid="trial-bumps">
      <div className="flex items-center gap-2 mb-1">
        <Sparkles size={14} className="text-primary" />
        <h3 className="font-semibold text-sm">Personalize seu teste</h3>
        <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider text-primary bg-primary/10 rounded-full px-2 py-0.5">Opcional</span>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Teste também os recursos extras sem pagar nada nos 7 dias. Você pode remover quando quiser.
      </p>
      <div className="space-y-2.5">
        {bumps.map((b) => {
          const q = value[b.id] || 0;
          const on = q > 0;
          const Icon = b.icon;
          return (
            <div
              key={b.id}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-3 transition-colors",
                on ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/30",
              )}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={`Adicionar ${b.title}`}
                onClick={() => set(b.id, on ? 0 : 1)}
                className={cn(
                  "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                  on ? "bg-primary border-primary text-primary-foreground" : "border-muted-foreground/40",
                )}
              >
                {on && <Check size={13} strokeWidth={3} />}
              </button>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold leading-tight">{b.title}</p>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-primary leading-tight">R$ 0,00</p>
                    <p className="text-[10px] text-muted-foreground">depois {brl(b.monthlyPriceCents)}/mês</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{b.description}</p>
                {on && (
                  <div className="mt-2 inline-flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
                    <button type="button" aria-label="Diminuir" onClick={() => set(b.id, q - 1)} className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-muted">
                      <Minus size={12} />
                    </button>
                    <span className="min-w-6 text-center text-xs font-semibold tabular-nums">{q}</span>
                    <button type="button" aria-label="Aumentar" onClick={() => set(b.id, q + 1)} className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-muted">
                      <Plus size={12} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
