import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { Products } from "./Products";
import { api } from "../services/api";
import { makeItem } from "../test/fixtures";

const items = [
  makeItem({
    id: 1,
    product_id: "SYN-1001",
    product_name: "Gwala Fresh Toned Milk 1L",
    category: "Dairy",
  }),
  makeItem({
    id: 2,
    product_id: "SYN-1019",
    product_name: "Crunchwala Salted Chips 90g",
    category: "Snacks",
  }),
];

vi.mock("../hooks/useInventoryData", () => ({
  useInventoryData: () => ({
    summary: { has_data: true },
    items,
    settings: null,
    loading: false,
    error: null,
    openItem: vi.fn(),
  }),
}));

describe("Products page", () => {
  it("groups products by category, shows the SKU and draws a history line", async () => {
    vi.spyOn(api, "history").mockResolvedValue([
      {
        run_id: 1,
        snapshot_date: "2026-11-09",
        recorded_stock: 90,
        expected_stock: 90,
        physical_stock: 80,
        shelf_count: 40,
        backroom_count: 40,
        finding_label: "Healthy",
      },
      {
        run_id: 2,
        snapshot_date: "2026-11-16",
        recorded_stock: 90,
        expected_stock: 90,
        physical_stock: 0,
        shelf_count: 0,
        backroom_count: 0,
        finding_label: "Phantom",
      },
    ] as never);
    render(
      <MemoryRouter>
        <Products />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /Dairy/ })).toBeTruthy();
    expect(screen.getByText("SKU SYN-1019")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getAllByRole("img", { name: /counted 0/ }).length).toBe(2),
    );
  });
});
