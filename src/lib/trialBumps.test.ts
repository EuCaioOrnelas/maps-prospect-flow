import { describe, it, expect } from "vitest";
import { trialBumpItems, monthlyAfterTrial, setupHelpUrl } from "./trialBumps";
import { getBumpsForPlan } from "@/config/orderBumps";

describe("trialBumps", () => {
  it("seis números e cinco packs de contatos e oportunidades somam R$984 de adicionais", () => {
    expect(monthlyAfterTrial(129, "growth", { numbers: 6, contacts: 5, opportunities: 5 })).toBe(1113);
  });
  it("cinco adicionais multiplicam capacidade e preço por cinco", () => {
    const selection = { numbers: 5, contacts: 5, opportunities: 5 };
    const items = trialBumpItems("growth", selection);
    const capacity = getBumpsForPlan("growth").map((bump) => {
      const item = items.find((entry) => entry.id === bump.id);
      return { id: bump.id, capacity: (item?.quantity ?? 0) * bump.step };
    });
    expect(capacity).toEqual([
      { id: "numbers", capacity: 5 },
      { id: "contacts", capacity: 5000 },
      { id: "opportunities", capacity: 5000 },
    ]);
    expect(monthlyAfterTrial(129, "growth", selection)).toBe(1064);
  });
  it("Atendimento não aceita expansão de oportunidades", () => {
    expect(trialBumpItems("start", { numbers: 1, opportunities: 1 })).toEqual([{ id: "numbers", quantity: 1 }]);
  });
  it("soma plano + expansões após o teste (Growth R$129 + R$49 + R$99)", () => {
    expect(monthlyAfterTrial(129, "growth", { numbers: 1, opportunities: 1 })).toBe(277);
  });
  it("limita a 10 unidades e ignora negativos", () => {
    expect(trialBumpItems("growth", { contacts: 50, numbers: -2 })).toEqual([{ id: "contacts", quantity: 10 }]);
  });
  it("abre o WhatsApp da equipe com a mensagem pronta", () => {
    expect(setupHelpUrl()).toContain("wa.me/5544991487211?text=");
  });
});
