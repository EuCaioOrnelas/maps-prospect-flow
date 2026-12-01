import { Minus, Plus, Sparkles } from "lucide-react";
import { getBumpsForPlan, type OrderBumpId, type OrderBumpSelection } from "@/config/orderBumps";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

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
        Teste também os recursos extras sem pagar nada nos 7 dias. Você pode remover quando quiser.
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
                "flex items-start gap-3 rounded-lg border p-3 transition-colors",
                on ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/30",
              )}
            >
              <Checkbox
                checked={on}
                aria-label={`Adicionar ${b.title}`}
                onCheckedChange={(checked) => set(b.id, checked === true ? 1 : 0)}
                className="mt-1 h-5 w-5 shrink-0"
              />
              <div className="flex w-24 shrink-0 flex-col items-center gap-2 self-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon size={22} strokeWidth={1.75} />
                </div>
                <div className="flex h-8 w-full items-center justify-between rounded-md border border-border bg-background" role="group" aria-label={`Quantidade de ${b.title}`}>
                  <Button type="button" variant="ghost" size="icon" disabled={q === 0} aria-label={`Diminuir ${b.title}`} onClick={() => set(b.id, q - 1)} className="h-8 w-8 shrink-0 rounded-md p-0">
                    <Minus />
                  </Button>
                  <span className="min-w-6 text-center text-xs font-semibold tabular-nums">{q}</span>
                  <Button type="button" variant="ghost" size="icon" disabled={q === 10} aria-label={`Aumentar ${b.title}`} onClick={() => set(b.id, q + 1)} className="h-8 w-8 shrink-0 rounded-md p-0">
                    <Plus />
                  </Button>
                </div>
                <span className="text-[10px] text-muted-foreground">Quantidade</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <p className="text-sm font-semibold leading-tight">{b.title}</p>
                  <p className="text-sm font-bold text-primary leading-tight">R$ 0,00 <span className="text-[10px] font-normal text-muted-foreground">no teste</span></p>
                </div>
                <p className="mt-2 text-xs font-medium leading-relaxed">Cada adicional: {perUnit}.</p>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">Após o teste: {brl(b.monthlyPriceCents)}/mês por adicional.</p>
                <div className="mt-2 border-t border-border/60 pt-2" aria-live="polite" aria-atomic="true">
                  <p className={cn("text-xs font-semibold leading-relaxed", on ? "text-primary" : "text-muted-foreground")}>
                    {on ? `${q}× adicionais · ${total}` : "Nenhum adicional selecionado"}
                  </p>
                  {on && <p className="mt-1 text-xs text-muted-foreground">Total após o teste: <span className="font-semibold text-foreground">{brl(b.monthlyPriceCents * q)}/mês</span></p>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
