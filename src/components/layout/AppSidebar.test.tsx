import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), toast: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
vi.mock("sonner", () => ({ toast: { error: mocks.toast } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ profile: {}, signOut: vi.fn() }) }));
vi.mock("@/hooks/useAdminCheck", () => ({ useAdminCheck: () => ({ isAdmin: true }) }));
vi.mock("@/hooks/useChatUnreadBadge", () => ({ useChatUnreadBadge: () => 0 }));
vi.mock("@/hooks/useAccountRole", () => ({ useAccountRole: () => ({ role: "owner" }) }));
vi.mock("./AccountMenu", () => ({ AccountMenu: () => null }));
vi.mock("./OpportunityUsage", () => ({ OpportunityUsage: () => null }));
vi.mock("./SidebarNavItem", () => ({ SidebarNavItem: ({ title, onClick }: { title: string; onClick?: () => void }) => <button onClick={onClick}>{title}</button> }));
import { AppSidebar } from "./AppSidebar";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

function setup() {
  const tab = { location: { href: "" }, closed: false, opener: {}, close: vi.fn() };
  vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
  render(<MemoryRouter><AppSidebar /></MemoryRouter>);
  return tab;
}

it("opens the requested login URL for an active integrated WiizePay account", async () => {
  mocks.invoke.mockResolvedValue({ data: { connection: { status: "active" } }, error: null });
  const tab = setup();
  fireEvent.click(screen.getByRole("button", { name: "Pagamentos" }));
  await waitFor(() => expect(tab.location.href).toBe("https://www.wiizepay.com/auth?modo=entrar"));
  expect(mocks.invoke).toHaveBeenCalledWith("wiize-pay-connect", { body: { action: "status" } });
  expect(tab.opener).toBeNull();
});

it.each([null, { status: "disconnected" }])("opens the home page without an active integration: %j", async (connection) => {
  mocks.invoke.mockResolvedValue({ data: { connection }, error: null });
  const tab = setup();
  fireEvent.click(screen.getByRole("button", { name: "Pagamentos" }));
  await waitFor(() => expect(tab.location.href).toBe("https://www.wiizepay.com"));
});

it("does not guess a destination when integration status fails", async () => {
  mocks.invoke.mockResolvedValue({ data: null, error: new Error("network") });
  const tab = setup();
  fireEvent.click(screen.getByRole("button", { name: "Pagamentos" }));
  await waitFor(() => expect(tab.close).toHaveBeenCalledOnce());
  expect(tab.location.href).toBe("");
  expect(mocks.toast).toHaveBeenCalledOnce();
});