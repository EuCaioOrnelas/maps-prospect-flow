import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ parse: vi.fn(), importFlow: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/lib/flowTransfer", () => ({ FLOW_FILE_MAX_BYTES: 10485760, parseFlowFile: mocks.parse, importFlowPackage: mocks.importFlow, exportSavedFlow: vi.fn(), downloadFlowFile: vi.fn() }));
import { FlowTransferDialog } from "./FlowTransferDialog";
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function open() {
  mocks.parse.mockReturnValue({ flow: { name: "Meu fluxo", settings: { channel: "whatsapp" } }, nodes: [], edges: [] });
  render(<QueryClientProvider client={new QueryClient()}><FlowTransferDialog open onOpenChange={() => {}} /></QueryClientProvider>);
}
function file() { return { name: "meu-fluxo.json", size: 200, text: () => Promise.resolve("conteudo") } as File; }
function dropZone() { return screen.getByRole("button", { name: /Selecionar arquivo/ }); }
it("validates a dropped file through the same parser without importing until confirmation", async () => {
  open();
  fireEvent.drop(dropZone(), { dataTransfer: { files: [file()] } });
  await waitFor(() => expect(mocks.parse).toHaveBeenCalledWith("conteudo"));
  expect((screen.getByLabelText("Nome da nova cópia") as HTMLInputElement).value).toBe("Meu fluxo (importado)");
  expect(mocks.importFlow).not.toHaveBeenCalled();
});
it("keeps the file picker available and validates its selected file", async () => {
  open();
  fireEvent.change(screen.getByLabelText(/Arquivo do fluxo/), { target: { files: [file()] } });
  await waitFor(() => expect(mocks.parse).toHaveBeenCalledWith("conteudo"));
});
it("removes the selection and prevents import of the removed file", async () => {
  open(); fireEvent.drop(dropZone(), { dataTransfer: { files: [file()] } });
  await waitFor(() => expect(screen.getByLabelText("Nome da nova cópia")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Remover arquivo selecionado" }));
  expect(screen.queryByLabelText("Nome da nova cópia")).toBeNull();
  expect((screen.getByRole("button", { name: "Importar como rascunho" }) as HTMLButtonElement).disabled).toBe(true);
});
it("opens the file picker when the drop area itself is clicked", () => {
  open();
  const input = screen.getByLabelText(/Arquivo do fluxo/) as HTMLInputElement;
  const opened = vi.fn();
  input.addEventListener("click", opened);
  fireEvent.click(dropZone());
  expect(opened).toHaveBeenCalledTimes(1);
});
it("rejects multiple dropped files rather than silently choosing one", () => {
  open(); fireEvent.drop(dropZone(), { dataTransfer: { files: [file(), file()] } });
  expect(screen.getByRole("alert").textContent).toContain("apenas um arquivo");
  expect(mocks.parse).not.toHaveBeenCalled();
});