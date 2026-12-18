// Mirrors backend/app/schemas.py. Keep both files in sync.

export type AlertStatus = "open" | "investigating" | "resolved";
export type Resolution =
  "stock_found" | "record_corrected" | "confirmed_loss" | "false_alarm";
export type Priority = "High" | "Medium" | "Low" | "None";
export type Finding =
  | "phantom_stock_out"
  | "unaccounted_stock"
  | "record_error"
  | "ledger_anomaly"
  | "replenish_shelf"
  | "low_shelf"
  | "true_stock_out"
  | "healthy";

export interface ScoreFactor {
  factor: string;
  points: number;
  max_points: number;
  detail: string;
}

export interface AlertBrief {
  id: number;
  status: AlertStatus;
  resolution: Resolution | null;
  note: string;
  updated_at: string;
}

export interface Item {
  id: number;
  run_id: number;
  product_id: string;
  product_name: string;
  category: string;
  unit_price: number;
  opening_stock: number;
  stock_received: number;
  units_sold: number;
  returns: number;
  transfers_out: number;
  adjustments: number;
  recorded_stock: number;
  shelf_count: number;
  backroom_count: number;
  period_days: number;
  scenario: string;
  expected_stock: number;
  record_gap: number;
  physical_stock: number;
  unaccounted_units: number;
  sales_velocity: number;
  value_at_risk: number;
  finding: Finding;
  finding_label: string;
  flags: string[];
  flag_labels: string[];
  score: number;
  priority: Priority;
  score_breakdown: ScoreFactor[];
  reasons: string[];
  recommended_action: string;
  /** Flagged in how many of the last `recent_window` snapshots (up to 4, including this one). */
  recent_flags: number;
  recent_window: number;
  /** Flagged in at least 3 of the last 4 snapshots. */
  recurring: boolean;
  /** Flagged now but not in the previous snapshot. */
  new_this_snapshot: boolean;
  alert: AlertBrief | null;
}

export interface Run {
  id: number;
  snapshot_date: string;
  source_filename: string;
  created_at: string;
  rows_received: number;
  rows_rejected: number;
  total_products: number;
  flagged_products: number;
  high: number;
  medium: number;
  low: number;
  phantom_suspects: number;
  discrepancy_units: number;
  value_at_risk: number;
}

export interface CountBucket {
  key: string;
  label: string;
  count: number;
}

export interface Summary {
  has_data: boolean;
  run: Run | null;
  total_products: number;
  requiring_verification: number;
  high_priority: number;
  open_high_priority: number;
  value_at_risk: number;
  recorded_total: number;
  expected_total: number;
  physical_total: number;
  findings: CountBucket[];
  priorities: CountBucket[];
  statuses: CountBucket[];
  previous_run: Run | null;
  recurring_products: number;
  new_this_snapshot: number;
}

export interface RowError {
  row: number | null;
  product_id: string | null;
  field: string | null;
  message: string;
}

export interface UploadResult {
  run: Run;
  rows_received: number;
  rows_imported: number;
  rows_rejected: number;
  errors: RowError[];
  flagged_products: number;
  high_priority: number;
}

export interface Settings {
  tolerance_units: number;
  high_threshold: number;
  medium_threshold: number;
  currency: string;
}

export interface AlertUpdate {
  status: AlertStatus;
  resolution?: Resolution | null;
  note: string;
}

/** Body for POST /api/analyse (landing-page demo; nothing is stored). */
export interface AnalyseInput {
  product_name: string;
  unit_price: number;
  opening_stock: number;
  stock_received: number;
  units_sold: number;
  returns: number;
  transfers_out: number;
  adjustments: number;
  recorded_stock: number;
  shelf_count: number;
  backroom_count: number;
  period_days: number;
}

export interface AnalyseResult {
  expected_stock: number;
  record_gap: number;
  physical_stock: number;
  unaccounted_units: number;
  sales_velocity: number;
  value_at_risk: number;
  finding: Finding;
  finding_label: string;
  flags: string[];
  flag_labels: string[];
  score: number;
  priority: Priority;
  score_breakdown: ScoreFactor[];
  reasons: string[];
  recommended_action: string;
}

export interface HistoryPoint {
  run_id: number;
  snapshot_date: string;
  recorded_stock: number;
  expected_stock: number;
  physical_stock: number;
  shelf_count: number;
  backroom_count: number;
  finding: string;
  finding_label: string;
  score: number;
  priority: Priority;
}

export type Role = "admin" | "area_manager" | "store_manager";

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  store_id: string | null;
  is_active: boolean;
}

export interface SignInResult {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: AuthUser;
}

// ---- R1: daily "go check this shelf" lists (backend /api/r1) ----
export type ShelfType = "phantom" | "misplaced" | "delisted";
export type CheckOutcome = "phantom" | "misplaced" | "on_shelf" | "delisted";

export interface R1Store {
  store_id: string;
  store_name: string;
  format: string;
  city: string;
  state: string;
  label_split: string;
}

export interface ShelfFlag {
  flag_id: number;
  rank: number;
  sku_id: string;
  sku_name: string;
  category: string;
  confidence: number;
  reason: string;
  predicted_type: ShelfType;
  type_probabilities: Record<ShelfType, number>;
  days_without_sale: number;
  system_on_hand: number;
  usual_daily_sales: number;
  unit_price_inr: number;
  margin_at_risk_per_day_inr: number;
  new_today: boolean;
}

export interface DailyList {
  store_id: string;
  date: string;
  mode: "official" | "fresh";
  n_new_today: number;
  margin_at_risk_per_day_inr: number;
  rotated_out: unknown[];
  items: ShelfFlag[];
}

export interface ChainRow {
  store_id: string;
  store_name: string;
  format: string;
  city: string;
  n_flags: number;
  n_new_today: number;
  margin_at_risk_per_day_inr: number;
  top_reason: string | null;
}

export interface ShelfSeries {
  sku: {
    sku_id: string;
    sku_name: string;
    category: string;
    unit_price_inr: number;
    case_pack: number;
  };
  points: {
    date: string;
    units_sold: number;
    on_hand_eod: number | null;
    on_promo: boolean;
  }[];
  events: { date: string; type: string; units: number }[];
  shelf_checks: { business_date: string; outcome: string }[];
}

export interface ShelfCheckInput {
  store_id: string;
  sku_id: string;
  business_date: string;
  flag_id?: number;
  outcome?: CheckOutcome;
  shelf_count?: number;
  backroom_count?: number;
  note?: string;
}

export interface ShelfCheckResult {
  check_id: number;
  outcome: CheckOutcome;
  engine: {
    finding_label: string;
    reasons: string[];
    recommended_action: string;
  } | null;
  on_hand_before: number | null;
  on_hand_after: number | null;
  reorder_suggestion: {
    cases: number;
    units: number;
    case_pack: number;
  } | null;
  margin_recovered_per_day_inr: number | null;
}

export interface ShelfCheckRecord {
  check_id: number;
  store_id: string;
  sku_id: string;
  business_date: string;
  outcome: CheckOutcome;
  shelf_count: number | null;
  backroom_count: number | null;
  note: string | null;
}

export interface IntelligencePeriod {
  start: string;
  end: string;
  first_date: string;
  last_date: string;
}

export interface ChainStoreRisk {
  store_id: string;
  store_name: string;
  format: string;
  city: string;
  flagged_shelves: number;
  repeat_shelves: number;
  repeat_share_pct: number;
  today_flags: number;
  margin_at_risk_per_day_inr: number;
  days_with_lists: number;
}

export interface ChainCategoryRisk {
  category: string;
  flagged_shelves: number;
  repeat_shelves: number;
  repeat_share_pct: number;
}

export interface CrossStoreSku {
  sku_id: string;
  sku_name: string;
  category: string;
  store_count: number;
  flag_days: number;
  repeat_shelves: number;
  store_ids: string[];
  store_dates: Record<string, string>;
}

export interface ChainIntelligenceReport extends IntelligencePeriod {
  store_count: number;
  covered_store_days: number;
  flagged_shelves: number;
  repeat_shelves: number;
  cross_store_skus: number;
  delisted_slots_excluded: number;
  margin_at_risk_per_day_inr: number;
  stores: ChainStoreRisk[];
  categories: ChainCategoryRisk[];
  cross_store: CrossStoreSku[];
}

export type FollowUpStatus =
  | "sale_observed"
  | "no_sale_observed"
  | "monitoring"
  | "awaiting_data"
  | "not_applicable";

export interface RecoveryItem {
  check_id: number;
  store_id: string;
  store_name: string;
  sku_id: string;
  sku_name: string;
  category: string;
  business_date: string;
  outcome: CheckOutcome;
  action_recorded: boolean;
  reorder_cases: number | null;
  days_to_check: number | null;
  estimated_daily_margin_inr: number | null;
  status: FollowUpStatus;
  observed_days: number;
  observed_units: number;
  first_sale_date: string | null;
  reflagged: boolean;
}

export interface RecoveryReport extends IntelligencePeriod {
  store_id: string | null;
  check_records: number;
  checked_shelves: number;
  confirmed_issues: number;
  actions_recorded: number;
  sale_observed: number;
  no_sale_observed: number;
  pending_monitoring: number;
  reflagged: number;
  estimated_daily_margin_inr: number;
  average_days_to_check: number | null;
  details_limit: number;
  items: RecoveryItem[];
}
