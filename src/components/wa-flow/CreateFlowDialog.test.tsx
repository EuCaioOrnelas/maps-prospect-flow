import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ insert: vi.fn(), navigate: vi.fn(), invoke: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("@/hooks/useWebhookGate", () => ({ useWebhookGate: () => ({ connections: [], loading: false }) }));
vi.mock("react-router-dom", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => {
    const query: any = { select: () => query, eq: () => query, neq: () => query,
      insert: (payload: unknown) => { mocks.insert(payload); return query; },
      update: () => query,
      single: () => Promise.resolve({ data: { id: "draft" }, error: null }),
      then: (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve) };
    return query;
  },
  functions: { invoke: mocks.invoke },
} }));

import { CreateFlowDialog } from "./CreateFlowDialog";
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function openDialog() {
  mocks.invoke.mockResolvedValue({ data: {}, error: null });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <CreateFlowDialog open onOpenChange={() => {}} />
  </QueryClientProvider>);
}

it("creates a blank draft without any connected number", async () => {
  openDialog();
  fireEvent.click(screen.getByRole("button", { name: /Fluxo em branco/ }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith("/fluxos/draft"));
  expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ user_id: "owner", waba_connection_id: null }));
  expect(mocks.insert.mock.calls[0][0].status).not.toBe("active");
});

it("generates an AI draft without any connected number", async () => {
  openDialog();
  fireEvent.click(screen.getByRole("button", { name: /Criar com IA/ }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Atendimento empresarial" } });
  fireEvent.click(screen.getByRole("button", { name: "Gerar fluxo com IA" }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith("/fluxos/draft"));
  expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ waba_connection_id: null }));
  expect(mocks.invoke).toHaveBeenCalledWith("generate-wa-flow", { body: { prompt: "Atendimento empresarial", flow_id: "draft", channel: "whatsapp" } });
});