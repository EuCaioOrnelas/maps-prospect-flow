import { describe, expect, it } from "vitest";
import { createAgentDraft, normalizeSdrObjective, validAgentObjective, validSupportFaq } from "./sdrConfig";

describe("agent roles", () => {
  it("preserves the existing commercial configuration", () => {
    const draft = createAgentDraft("comercial");
    expect(draft.objective).toBe("reuniao");
    expect(draft.triggers.outbound_prospect).toBe(true);
    expect(draft.knowledge.products_list).toHaveLength(1);
  });
  it("support starts without sales, prospecting or automatic follow-ups", () => {
    const draft = createAgentDraft("suporte");
    expect(draft.objective).toBe("suporte");
    expect(draft.operation_mode).toBe("tradicional");
    expect(draft.knowledge.products_list).toEqual([]);
    expect(draft.triggers.outbound_prospect).toBe(false);
    expect(draft.triggers.outbound_reactivate).toBe(false);
    expect(draft.closing.followup_max).toBe(0);
  });
  it("requires a written support objective", () => {
    const draft = { ...createAgentDraft("suporte"), name: "Suporte" };
    expect(validAgentObjective(draft)).toBe(false);
    expect(validAgentObjective({ ...draft, objective_custom: "Orientar abertura de sinistros empresariais" })).toBe(true);
  });
  it("FAQ is optional but started entries require both question and answer", () => {
    expect(validSupportFaq([])).toBe(true);
    expect(validSupportFaq([{ question: "", answer: "" }])).toBe(true);
    expect(validSupportFaq([{ question: "Como abrir sinistro?", answer: "" }])).toBe(false);
    expect(validSupportFaq([{ question: "", answer: "Consulte o portal oficial" }])).toBe(false);
    expect(validSupportFaq([{ question: "Como abrir sinistro?", answer: "Consulte o portal oficial" }])).toBe(true);
  });
  it("preserves support when reopening and keeps legacy normalization", () => {
    expect(normalizeSdrObjective("suporte")).toBe("suporte");
    expect(normalizeSdrObjective("qualificar")).toBe("reuniao");
  });
  it("creates isolated draft objects", () => {
    const draft = createAgentDraft("suporte");
    draft.knowledge.faq_list[0].question = "Teste";
    expect(createAgentDraft("comercial").knowledge.faq_list[0].question).toBe("");
  });
});