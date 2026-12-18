import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppLayout } from "./AppLayout";
import type { AuthUser } from "../types";

const auth = vi.hoisted(() => ({ user: null as AuthUser | null }));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: auth.user, signOut: vi.fn() }),
  ROLE_LABELS: { admin: "Administrator", store_manager: "Store manager" },
}));
vi.mock("../hooks/useInventoryData", () => ({
  useInventoryData: () => ({ items: [], summary: null, openItem: vi.fn() }),
}));
vi.mock("../components/ItemDrawer", () => ({ ItemDrawer: () => null }));

function dashboard() {
  return render(
    <MemoryRouter initialEntries={["/overview"]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="*" element={<div>Dashboard content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  auth.user = null;
});

describe("dashboard navigation", () => {
  it("keeps all ten pages and updates the active navigation link", () => {
    dashboard();
    const nav = within(
      screen.getByRole("navigation", { name: "Main navigation" }),
    );
    expect(nav.getAllByRole("link")).toHaveLength(10);
    expect(
      nav.getByRole("link", { name: "Overview" }).getAttribute("aria-current"),
    ).toBe("page");
    fireEvent.click(nav.getByRole("link", { name: "Chain intelligence" }));
    expect(
      nav
        .getByRole("link", { name: "Chain intelligence" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByRole("heading", { name: "Chain intelligence", level: 1 }),
    ).toBeTruthy();
  });

  it("shows the same accessible links in the mobile drawer and closes on Escape", () => {
    dashboard();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const nav = within(
      screen.getByRole("navigation", { name: "Mobile navigation" }),
    );
    expect(nav.getAllByRole("link")).toHaveLength(10);
    expect(nav.getByRole("link", { name: "Recovery tracker" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("navigation", { name: "Mobile navigation" }),
    ).toBeNull();
  });

  it("preserves store-manager access rules", () => {
    auth.user = {
      id: 1,
      email: "manager@test.local",
      full_name: "Store Manager",
      role: "store_manager",
      store_id: "STR-TEST",
      is_active: true,
    };
    dashboard();
    const nav = within(
      screen.getByRole("navigation", { name: "Main navigation" }),
    );
    expect(nav.queryByRole("link", { name: "Chain intelligence" })).toBeNull();
    expect(nav.getByRole("link", { name: "Recovery tracker" })).toBeTruthy();
  });
});
