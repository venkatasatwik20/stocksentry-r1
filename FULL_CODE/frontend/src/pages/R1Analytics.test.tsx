import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecoveryTracker } from "./RecoveryTracker";
import { ChainIntelligence } from "./ChainIntelligence";
import { api } from "../services/api";
import type {
  AuthUser,
  ChainIntelligenceReport,
  RecoveryReport,
} from "../types";

const auth = vi.hoisted(() => ({ user: null as AuthUser | null }));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: auth.user, checking: false, can: () => !!auth.user }),
}));
const admin = {
  id: 1,
  role: "admin",
  email: "admin@test.local",
  full_name: "Test",
  store_id: null,
  is_active: true,
} as AuthUser;
const period = {
  start: "2026-09-17",
  end: "2026-09-30",
  first_date: "2026-06-04",
  last_date: "2026-09-30",
};
const chain: ChainIntelligenceReport = {
  ...period,
  store_count: 1,
  covered_store_days: 14,
  flagged_shelves: 9,
  repeat_shelves: 4,
  cross_store_skus: 0,
  delisted_slots_excluded: 1,
  margin_at_risk_per_day_inr: 42,
  stores: [
    {
      store_id: "STR-AAA",
      store_name: "Saffron Test Store",
      format: "Express",
      city: "Kochi",
      flagged_shelves: 9,
      repeat_shelves: 4,
      repeat_share_pct: 44.4,
      today_flags: 2,
      margin_at_risk_per_day_inr: 42,
      days_with_lists: 14,
    },
  ],
  categories: [
    {
      category: "Dairy",
      flagged_shelves: 9,
      repeat_shelves: 4,
      repeat_share_pct: 44.4,
    },
  ],
  cross_store: [],
};
const recovery: RecoveryReport = {
  ...period,
  store_id: null,
  check_records: 2,
  checked_shelves: 1,
  confirmed_issues: 1,
  actions_recorded: 1,
  sale_observed: 1,
  no_sale_observed: 0,
  pending_monitoring: 0,
  reflagged: 0,
  estimated_daily_margin_inr: 12,
  average_days_to_check: 0,
  details_limit: 200,
  items: [
    {
      check_id: 1,
      store_id: "STR-AAA",
      store_name: "Saffron Test Store",
      sku_id: "SKU-AAA",
      sku_name: "Test Butter",
      category: "Dairy",
      business_date: "2026-09-21",
      outcome: "misplaced",
      action_recorded: true,
      reorder_cases: null,
      days_to_check: 0,
      estimated_daily_margin_inr: 12,
      status: "sale_observed",
      observed_days: 7,
      observed_units: 3,
      first_sale_date: "2026-09-23",
      reflagged: false,
    },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
  auth.user = null;
});

describe("Chain intelligence", () => {
  it("renders actual API recurrence and uses the store format filter", async () => {
    const request = vi.spyOn(api, "r1Intelligence").mockResolvedValue(chain);
    render(
      <MemoryRouter>
        <ChainIntelligence />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Saffron Test Store")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Saffron Test Store/ })
        .getAttribute("href"),
    ).toContain("store=STR-AAA");
    fireEvent.change(screen.getByLabelText("Store format"), {
      target: { value: "Express" },
    });
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        "",
        14,
        "Express",
        expect.anything(),
      ),
    );
  });
  it("does not fetch chain intelligence for a store manager", () => {
    auth.user = { ...admin, role: "store_manager", store_id: "STR-AAA" };
    const request = vi.spyOn(api, "r1Intelligence");
    render(
      <MemoryRouter>
        <ChainIntelligence />
      </MemoryRouter>,
    );
    expect(screen.getByText("Area manager access required")).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
});

describe("Recovery tracker", () => {
  it("never requests manager records anonymously", () => {
    const request = vi.spyOn(api, "r1Recovery");
    render(
      <MemoryRouter>
        <RecoveryTracker />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
  it("shows real check details and distinguishes replay observations", async () => {
    auth.user = admin;
    vi.spyOn(api, "r1Stores").mockResolvedValue([]);
    vi.spyOn(api, "r1Recovery").mockResolvedValue(recovery);
    render(
      <MemoryRouter>
        <RecoveryTracker />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Test Butter")).toBeTruthy();
    expect(screen.getByText("Relocation recorded")).toBeTruthy();
    expect(screen.getByText("7/7 days · 3 units sold")).toBeTruthy();
    expect(
      screen.getByText(
        /not proof that an intervention caused revenue recovery/,
      ),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Filter follow-up"), {
      target: { value: "reflagged" },
    });
    expect(screen.getByText(/No checks match this filter/)).toBeTruthy();
  });
});
