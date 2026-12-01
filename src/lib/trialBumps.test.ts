import { describe, it, expect } from "vitest";
import { trialBumpItems, monthlyAfterTrial, setupHelpUrl } from "./trialBumps";

describe("trialBumps", () => {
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
