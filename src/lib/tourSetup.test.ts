import { describe, expect, it } from "vitest";
import { canShowTourSetup } from "./tourSetup";

describe("setup no guia interno", () => {
  it("não oferece setup na demonstração pública sem login", () => {
    expect(canShowTourSetup(false, true)).toBe(false);
  });
  it("não oferece setup em demonstração pública mesmo com uma sessão existente", () => {
    expect(canShowTourSetup(true, true)).toBe(false);
  });
  it("não oferece setup sem sessão fora da demonstração", () => {
    expect(canShowTourSetup(false, false)).toBe(false);
  });
  it("mantém setup para conta logada no guia interno, inclusive replay", () => {
    expect(canShowTourSetup(true, false)).toBe(true);
  });
});