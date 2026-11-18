import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ saved: null as any, onCreated: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" }, accountOwnerId: "owner" }) }));
vi.mock("@/hooks/useAccountMembers", () => ({ useAccountMembers: () => ({ members: [] }) }));
vi.mock("@/hooks/useSdrProducts", () => ({ useSdrProducts: () => ({ products: [], loading: false, reload: vi.fn() }) }));
vi.mock("./SDRProductCatalog", () => ({ SDRProductCatalog: () => null }));
vi.mock("./SDRIntelligenceStep", () => ({ SDRIntelligenceStep: ({ onConnectedChange }: any) => <input aria-label="Chave conectada" type="checkbox" onChange={() => onConnectedChange(true)} /> }));
vi.mock("sonner", () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const data = table === "user_waba_connections" ? [{ id: "number", nickname: "Número teste", display_phone_number: "5511999990000" }]
    : table === "company_profiles" ? { company_name: "Empresa Teste", company_niche: "Seguros", company_target_audience: "Empresas", company_differential: "Atendimento empresarial" } : [];
  const query: any = { select: () => query, eq: () => query, order: () => query, delete: () => query,
    insert: (payload: any) => { if (table === "sdr_agents") mocks.saved = payload; return query; },
    maybeSingle: () => Promise.resolve({ data: table === "sdr_agents" ? { id: "saved-agent" } : data, error: null }),
    then: (resolve: any) => Promise.resolve({ data, error: null }).then(resolve) };
  return query;
} } }));

import { SDRWizard } from "./SDRWizard";
Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
afterEach(() => { cleanup(); localStorage.clear(); mocks.saved = null; mocks.onCreated.mockClear(); });

it("creates support through the wizard with written objective, optional empty FAQ and no products", async () => {
  render(<SDRWizard open variant="page" onClose={() => {}} onCreated={mocks.onCreated} />);
  fireEvent.click(await screen.findByRole("button", { name: /Agente de Suporte/ }));
  fireEvent.change(await screen.findByPlaceholderText("Ex.: Suporte empresarial"), { target: { value: "Suporte empresas" } });
  expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Objetivo do atendimento" }), { target: { value: "Orientar sinistros empresariais" } });
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(await screen.findByRole("button", { name: /Selecionar números/ }));
  fireEvent.click(await screen.findByRole("option", { name: /Número teste/ }));
  fireEvent.keyDown(screen.getByPlaceholderText("Buscar por nome ou número..."), { key: "Escape" });
  for (let step = 2; step < 7; step++) {
    await waitFor(() => expect(screen.getByRole("button", { name: "Continuar" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(screen.getByText(`${step + 1} de 12`)).toBeInTheDocument());
  }
  expect(await screen.findByText("Perguntas e respostas (opcional)")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  for (let step = 8; step < 11; step++) {
    await waitFor(() => expect(screen.getByRole("button", { name: "Continuar" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await waitFor(() => expect(screen.getByText(`${step + 1} de 12`)).toBeInTheDocument());
  }
  fireEvent.click(await screen.findByRole("checkbox", { name: "Chave conectada" }));
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  fireEvent.click(await screen.findByRole("button", { name: "Criar agente" }));
  await waitFor(() => expect(mocks.onCreated).toHaveBeenCalledOnce());
  expect(mocks.saved.objective).toBe("suporte");
  expect(mocks.saved.objective_custom).toBe("Orientar sinistros empresariais");
  expect(mocks.saved.knowledge.products_list).toEqual([]);
  expect(mocks.saved.knowledge.faq_list).toEqual([]);
  expect(mocks.saved.operation_mode).toBe("tradicional");
  expect(mocks.saved.triggers.outbound_prospect).toBe(false);
}, 20000);