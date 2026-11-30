import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  setNumberResponsibles: vi.fn(),
  startChatBackup: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: OWNER_ID }, accountOwnerId: OWNER_ID }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/hooks/useAccountMembers", () => ({ useAccountMembers: () => ({ members: [] }) }));
vi.mock("@/hooks/useWabaResponsibles", () => ({
  useWabaResponsibles: () => ({ assignmentByUser: {}, setNumberResponsibles: mocks.setNumberResponsibles }),
}));
vi.mock("@/hooks/useChatBackup", () => ({ startChatBackup: mocks.startChatBackup }));
vi.mock("@/components/meta/ResponsiblesPicker", () => ({
  ResponsiblesPicker: ({ onChange }: { onChange: (ids: string[]) => void }) => (
    <button type="button" onClick={() => onChange([OWNER_ID])}>Escolher responsável</button>
  ),
}));

import { MetaManualSetup } from "./MetaManualSetup";

function fillForm() {
  fireEvent.change(screen.getByLabelText(/Access Token/), { target: { value: "  token-1234567890  " } });
  fireEvent.change(screen.getByLabelText(/WABA ID/), { target: { value: "1967 6596 4381 7555" } });
  fireEvent.change(screen.getByLabelText(/Phone Number ID/), { target: { value: "1008 7712 7231 9924" } });
  fireEvent.click(screen.getByRole("button", { name: "Escolher responsável" }));
}

describe("MetaManualSetup", () => {
  beforeEach(() => {
    mocks.setNumberResponsibles.mockResolvedValue(undefined);
    mocks.startChatBackup.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("valida no servidor e reutiliza os IDs limpos ao salvar a conexão", async () => {
    const onConnectionSaved = vi.fn();
    mocks.invoke.mockResolvedValue({
      data: {
        success: true,
        connection: {
          id: "connection-1",
          waba_id: "1967659643817555",
          phone_number_id: "1008771272319924",
          display_phone_number: "+55 11 99999-9999",
          business_name: "Empresa do cliente",
          status: "active",
          nickname: null,
        },
      },
      error: null,
    });
    render(<MetaManualSetup embedded onConnectionSaved={onConnectionSaved} />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Conectar número" }));

    await waitFor(() => expect(onConnectionSaved).toHaveBeenCalledOnce());
    expect(mocks.invoke).toHaveBeenCalledWith("meta-webhook-config", {
      body: {
        action: "connect_manual",
        access_token: "token-1234567890",
        waba_id: "1967659643817555",
        phone_number_id: "1008771272319924",
        nickname: null,
        responsible_user_id: OWNER_ID,
      },
    });
    expect(onConnectionSaved).toHaveBeenCalledWith(expect.objectContaining({
      id: "connection-1",
      access_token: "token-1234567890",
      phone_number_id: "1008771272319924",
    }));
    expect(mocks.setNumberResponsibles).toHaveBeenCalledWith("connection-1", [OWNER_ID]);
  });

  it("mostra o motivo real devolvido pela validação da Meta", async () => {
    const onConnectionSaved = vi.fn();
    mocks.invoke.mockResolvedValue({
      data: { success: false, message: "A Meta não encontrou esse Phone Number ID." },
      error: null,
    });
    render(<MetaManualSetup embedded onConnectionSaved={onConnectionSaved} />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Conectar número" }));

    await screen.findByText("A Meta não encontrou esse Phone Number ID.");
    expect(onConnectionSaved).not.toHaveBeenCalled();
    expect(mocks.setNumberResponsibles).not.toHaveBeenCalled();
  });

  it("substitui Failed to fetch por orientação compreensível sem apagar o formulário", async () => {
    mocks.invoke.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<MetaManualSetup embedded onConnectionSaved={vi.fn()} />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Conectar número" }));

    await screen.findByText(/Não foi possível falar com o servidor da Wiize/);
    expect(screen.getByLabelText(/Phone Number ID/)).toHaveValue("1008 7712 7231 9924");
    expect(screen.queryByText("Failed to fetch")).not.toBeInTheDocument();
  });
});
