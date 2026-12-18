import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ShelfChecks } from "./ShelfChecks";
import { api } from "../services/api";
import type { DailyList } from "../types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: 1, role: "store_manager", store_id: "STR-AAA" }, checking: false, can: () => true }),
}));
vi.mock("../hooks/useToast", () => ({ useToast: () => ({ notify: vi.fn() }) }));

const list: DailyList = {
  store_id: "STR-AAA", date: "2026-09-30", mode: "official", n_new_today: 1, margin_at_risk_per_day_inr: 12, rotated_out: [],
  items: [{
    flag_id: 7, rank: 1, sku_id: "SKU-BBB", sku_name: "Test Butter", category: "Dairy", confidence: 0.9, reason: "No sales for 9 days",
    predicted_type: "phantom", type_probabilities: { phantom: 0.9, misplaced: 0.1, delisted: 0 }, days_without_sale: 9,
    system_on_hand: 12, usual_daily_sales: 1, unit_price_inr: 60, margin_at_risk_per_day_inr: 12, new_today: true,
  }],
};

describe("ShelfChecks", () => {
  it("shows the store's list and validates counts before recording a check", async () => {
    vi.spyOn(api, "r1Stores").mockResolvedValue([{ store_id: "STR-AAA", store_name: "Test Store", format: "Express", city: "Kochi", state: "Kerala", label_split: "dev" }]);
    vi.spyOn(api, "r1Dates").mockResolvedValue(["2026-09-29", "2026-09-30"]);
    vi.spyOn(api, "r1List").mockResolvedValue(list);
    vi.spyOn(api, "r1Checks").mockResolvedValue([]);
    vi.spyOn(api, "r1Series").mockResolvedValue({ sku: { sku_id: "SKU-BBB", sku_name: "Test Butter", category: "Dairy", unit_price_inr: 60, case_pack: 12 }, points: [], events: [], shelf_checks: [] });
    const record = vi.spyOn(api, "r1RecordCheck").mockResolvedValue({
      check_id: 1, outcome: "misplaced", engine: null, on_hand_before: 12, on_hand_after: 12, reorder_suggestion: null, margin_recovered_per_day_inr: 12,
    });
    render(<MemoryRouter><ShelfChecks /></MemoryRouter>);
    expect(await screen.findByText("Test Butter")).toBeTruthy();
    expect(api.r1List).toHaveBeenCalledWith("STR-AAA", "2026-09-30", "official", expect.anything());

    fireEvent.click(screen.getByText("Test Butter"));
    await waitFor(() => expect(api.r1Series).toHaveBeenCalledWith("STR-AAA", "SKU-BBB", "2026-09-29", expect.anything()));
    fireEvent.change(screen.getByLabelText("Units on the shelf"), { target: { value: "two" } });
    fireEvent.click(screen.getByRole("button", { name: "Record check" }));
    expect(screen.getByRole("alert").textContent).toMatch(/whole numbers/);
    expect(record).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Units on the shelf"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Units in the backroom"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Record check" }));
    await waitFor(() => expect(record).toHaveBeenCalledWith(expect.objectContaining({ flag_id: 7, shelf_count: 0, backroom_count: 5, business_date: "2026-09-30" })));
    expect(await screen.findByText(/Recorded:/)).toBeTruthy();
  });
});
