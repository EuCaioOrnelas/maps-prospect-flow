import { useState } from "react";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyBumpSelection } from "@/config/orderBumps";
import { TrialBumpsPicker } from "./TrialBumpsPicker";

afterEach(cleanup);

describe("seleção de adicionais", () => {
  it("clicar no card seleciona um adicional", () => {
    const onChange = vi.fn();
    render(<TrialBumpsPicker planKey="growth" value={emptyBumpSelection()} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar Expansão Comercial" }));
    expect(onChange).toHaveBeenCalledWith({ numbers: 0, contacts: 0, opportunities: 1 });
  });

  it("clicar no card selecionado remove os adicionais", () => {
    const onChange = vi.fn();
    render(<TrialBumpsPicker planKey="growth" value={{ numbers: 5, contacts: 0, opportunities: 0 }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Remover Expansão de Atendimento" }));
    expect(onChange).toHaveBeenCalledWith({ numbers: 0, contacts: 0, opportunities: 0 });
  });

  it("mais e menos alteram apenas a quantidade, sem disparar a seleção do card", () => {
    function Picker() {
      const [value, setValue] = useState(emptyBumpSelection());
      return <TrialBumpsPicker planKey="growth" value={value} onChange={setValue} />;
    }
    render(<Picker />);
    const increase = screen.getByRole("button", { name: "Aumentar Expansão Comercial" });
    for (let i = 0; i < 5; i++) fireEvent.click(increase);
    const decrease = screen.getByRole("button", { name: "Diminuir Expansão Comercial" });
    for (let i = 0; i < 4; i++) fireEvent.click(decrease);
    expect(screen.getByRole("button", { name: "Remover Expansão Comercial" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(decrease);
    expect(screen.getByRole("button", { name: "Adicionar Expansão Comercial" }).getAttribute("aria-pressed")).toBe("false");
  });
});