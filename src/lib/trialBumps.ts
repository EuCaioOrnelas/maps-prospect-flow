import { ORDER_BUMPS, getBumpsForPlan, type OrderBumpId, type OrderBumpSelection } from "@/config/orderBumps";

/** Número pessoal da equipe para setup assistido (DDD 44). */
export const SETUP_HELP_WHATSAPP = "5544991487211";
export const SETUP_HELP_MESSAGE =
  "Olá! Acabei de criar minha conta na Wiize e preciso de ajuda para configurar tudo. Gostaria de um orçamento de setup personalizado (configuração da conta, atendimento e migração).";

export function setupHelpUrl(): string {
  return `https://wa.me/${SETUP_HELP_WHATSAPP}?text=${encodeURIComponent(SETUP_HELP_MESSAGE)}`;
}

/** Converte a seleção em itens aceitos para o plano (máx. 10 por expansão). */
export function trialBumpItems(planKey: string, selection: Partial<OrderBumpSelection>): Array<{ id: OrderBumpId; quantity: number }> {
  const allowed = new Set(getBumpsForPlan(planKey).map((b) => b.id));
  return ORDER_BUMPS.flatMap((b) => {
    const q = Math.floor(Number(selection[b.id] || 0));
    if (!allowed.has(b.id) || q <= 0) return [];
    return [{ id: b.id, quantity: Math.min(q, 10) }];
  });
}

/** Valor mensal (em reais) cobrado após o teste: plano + expansões escolhidas. */
export function monthlyAfterTrial(planMonthly: number, planKey: string, selection: Partial<OrderBumpSelection>): number {
  const extras = trialBumpItems(planKey, selection).reduce((sum, item) => {
    const def = ORDER_BUMPS.find((b) => b.id === item.id)!;
    return sum + (def.monthlyPriceCents / 100) * item.quantity;
  }, 0);
  return planMonthly + extras;
}
