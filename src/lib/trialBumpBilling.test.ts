import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { ORDER_BUMPS } from "@/config/orderBumps";

const source = readFileSync("supabase/functions/create-stripe-trial/index.ts", "utf8");
const helpers = source.slice(source.indexOf("const TRIAL_BUMP_PRICES:"), source.indexOf("async function assertPriceUsable"));
const { trialBumpLines, assertTrialBumpPrices } = runInNewContext(ts.transpileModule(
  `${helpers}\nglobalThis.helpers = { trialBumpLines, assertTrialBumpPrices };`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText + "\nhelpers");

const validPrice = (amount: number) => ({ active: true, currency: "brl", unit_amount: amount, billing_scheme: "per_unit", recurring: { interval: "month", interval_count: 1, usage_type: "licensed" }, transform_quantity: null });

describe("cobrança dos adicionais do teste", () => {
  it("envia cinco packs de mil e seis números com os IDs do catálogo, sem aceitar preço do navegador", () => {
    const lines = trialBumpLines("growth", [
      { id: "contacts", quantity: 5, price: "forged", unit_amount: 0 },
      { id: "numbers", quantity: 6 },
      { id: "opportunities", quantity: 5 },
    ]);
    expect(lines).toEqual([
      { price: "price_1UNClwK8CM0R6xMMWVap9ge2", quantity: 5 },
      { price: "price_1UNClcK8CM0R6xMM0uMtVjvX", quantity: 6 },
      { price: "price_1UNCmEK8CM0R6xMMfGhL369a", quantity: 5 },
    ]);
  });

  it.each(ORDER_BUMPS)("confere o preço mensal de $id na Stripe", async (bump) => {
    const retrieve = vi.fn().mockResolvedValue(validPrice(bump.monthlyPriceCents));
    await assertTrialBumpPrices({ prices: { retrieve } }, [{ price: bump.stripePriceIdMonthly, quantity: 5 }]);
    expect(retrieve).toHaveBeenCalledWith(bump.stripePriceIdMonthly);
    retrieve.mockResolvedValue(validPrice(bump.monthlyPriceCents + 100));
    await expect(assertTrialBumpPrices({ prices: { retrieve } }, [{ price: bump.stripePriceIdMonthly, quantity: 5 }])).rejects.toThrow("diferente do informado");
  });

  it.each([
    { active: false }, { currency: "usd" }, { billing_scheme: "tiered" },
    { recurring: { interval: "year", interval_count: 1, usage_type: "licensed" } },
    { transform_quantity: { divide_by: 5, round: "up" } },
  ])("impede assinatura com preço incompatível: %j", async (override) => {
    const stripe = { prices: { retrieve: vi.fn().mockResolvedValue({ ...validPrice(4900), ...override }) } };
    await expect(assertTrialBumpPrices(stripe, [{ price: "price_1UNClcK8CM0R6xMM0uMtVjvX", quantity: 6 }])).rejects.toThrow("Nenhuma assinatura foi criada");
  });
});