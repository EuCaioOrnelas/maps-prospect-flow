import { Check, Minus, Plus, Sparkles } from "lucide-react";
import { getBumpsForPlan, type OrderBumpId, type OrderBumpSelection } from "@/config/orderBumps";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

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
    <div className="border-t border-border pt-4 sm:pt-5" data-testid="trial-bumps">
      <div className="flex items-center gap-2 mb-1">
        <Sparkles size={14} className="text-primary" />
        <h3 className="font-semibold text-sm">Personalize seu teste</h3>
        <span className="ml-auto text-[10px] font-semibold uppercase tracking-wider text-primary bg-primary/10 rounded-full px-2 py-0.5">Opcional</span>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Adicionais grátis por 7 dias. Cobrança apenas após o teste.
      </p>
      <div className="space-y-2.5">
        {bumps.map((b) => {
          const q = value[b.id] || 0;
          const on = q > 0;
          const Icon = b.icon;
          const perUnit = b.id === "numbers"
            ? "+1 número de WhatsApp e +1 usuário"
            : `+${b.step.toLocaleString("pt-BR")} ${b.unit}${b.id === "opportunities" ? "/mês" : " no CRM"}`;
          const total = b.id === "numbers"
            ? `+${q} ${q === 1 ? "número" : "números"} de WhatsApp e +${q} ${q === 1 ? "usuário" : "usuários"}`
            : `+${(q * b.step).toLocaleString("pt-BR")} ${b.unit}${b.id === "opportunities" ? "/mês" : " no CRM"}`;
          return (
            <div
              key={b.id}
              className={cn(
                "relative flex items-center gap-3 rounded-lg border p-3 transition-colors",
                on ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/30",
              )}
            >
              <Button
                type="button"
                variant="ghost"
                aria-pressed={on}
                aria-label={`${on ? "Remover" : "Adicionar"} ${b.title}`}
                onClick={() => set(b.id, on ? 0 : 1)}
                className="!absolute inset-0 h-full w-full rounded-lg p-0 hover:bg-transparent focus-visible:ring-inset"
              />
              <div className="pointer-events-none relative flex w-16 shrink-0 flex-col items-center gap-2">
                <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon size={22} strokeWidth={1.75} />
                </div>
                <div className="pointer-events-auto relative flex h-6 w-16 items-center justify-between rounded-md border border-border bg-background" role="group" aria-label={`Quantidade de ${b.title}`}>
                  <Button type="button" variant="ghost" size="icon" disabled={q === 0} aria-label={`Diminuir ${b.title}`} onClick={() => set(b.id, q - 1)} className="h-6 w-5 shrink-0 rounded-md p-0 [&_svg]:size-3">
                    <Minus />
                  </Button>
                  <span className="min-w-5 text-center text-[11px] font-semibold tabular-nums">{q}</span>
                  <Button type="button" variant="ghost" size="icon" disabled={q === 10} aria-label={`Aumentar ${b.title}`} onClick={() => set(b.id, q + 1)} className="h-6 w-5 shrink-0 rounded-md p-0 [&_svg]:size-3">
                    <Plus />
                  </Button>
                </div>
              </div>
              <div className="pointer-events-none relative min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold leading-tight">{b.title}</p>
                  <span aria-hidden="true" className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>
                    {on && <Check size={12} strokeWidth={3} />}
                  </span>
                </div>
                <div className="mt-1.5" aria-live="polite" aria-atomic="true">
                  <p className="text-xs leading-relaxed text-muted-foreground">{on ? `${q}× · ${total}` : `${perUnit} por adicional`}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    <span className="font-semibold text-primary">R$ 0 no teste</span> · depois {brl(b.monthlyPriceCents * (q || 1))}/mês{q > 1 ? ` (${q} × ${brl(b.monthlyPriceCents)})` : " por adicional"}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
