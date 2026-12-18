export const REPO_URL = "https://github.com/venkatasatwik20/stocksentry-r1";

// Official development results from detector/artifacts/metrics.json; not the hidden leaderboard.
const PROOF: { value: string; label: string; detail: string }[] = [
  {
    value: "52.02%",
    label: "Precision@20 on labelled development stores",
    detail:
      "Official scorer, with each validation store excluded from training; baseline 39.65%. Hidden test score is not yet known.",
  },
  {
    value: "14,000",
    label: "Ranked test-window predictions",
    detail:
      "20 shelves per store per day for all 25 stores across the 28-day test window.",
  },
  {
    value: "31.2%",
    label: "Relative lift over the official baseline",
    detail:
      "The LightGBM detector uses only data available before each list date. The submission is reproducible.",
  },
];

const AUDIENCE: { role: string; need: string }[] = [
  {
    role: "Store managers",
    need: "A ranked daily list of up to 20 shelves, with evidence and recommended checks.",
  },
  {
    role: "Regional operations",
    need: "Which products keep drifting, and how much stock is on record but not located.",
  },
  {
    role: "Loss prevention",
    need: "Confirmed losses separated from record errors and stock sitting in the backroom.",
  },
];

export function ProofSection() {
  return (
    <section id="proof" aria-labelledby="proof-title" className="scroll-mt-20">
      <div className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8 lg:py-24">
        <div>
          <h2
            id="proof-title"
            className="font-display text-[clamp(2rem,4vw,3rem)] font-bold leading-[1.05]"
          >
            Built to be checked
          </h2>
          <p className="mt-4 max-w-prose text-md leading-relaxed text-ink-soft">
            Historical detection uses a validated LightGBM model with evidence
            for every ranked shelf. The separate snapshot demo uses explainable
            reconciliation rules.
          </p>
        </div>

        <dl className="mt-10 grid gap-px overflow-hidden rounded-md border border-line bg-line md:grid-cols-3">
          {PROOF.map((p) => (
            <div key={p.label} className="bg-surface p-6">
              <dt className="text-ink-soft">
                <span className="num font-display block text-[2.5rem] font-bold leading-none text-ink">
                  {p.value}
                </span>
                <span className="mt-2 block font-semibold text-ink">
                  {p.label}
                </span>
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-ink-soft">
                {p.detail}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-14 grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
          <div>
            <h3 className="font-display text-xl font-bold sm:text-2xl">
              Who it is for
            </h3>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {AUDIENCE.map((a) => (
                <li
                  key={a.role}
                  className="grid gap-1 py-4 sm:grid-cols-[200px_1fr] sm:gap-4"
                >
                  <span className="font-semibold">{a.role}</span>
                  <span className="text-ink-soft">{a.need}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-display text-xl font-bold sm:text-2xl">
              What this prototype is
            </h3>
            <dl className="mt-4 space-y-3">
              <Fact
                term="Data"
                desc="Official synthetic R1 pack: 25 stores, 800 SKUs and 548 days. The separate snapshot demo has 44 sample products."
              />
              <Fact
                term="Input"
                desc="Historical sales and inventory pack; CSV uploads for the snapshot demo. No live POS or ERP connection yet."
              />
              <Fact
                term="Stack"
                desc="React and TypeScript, Python, FastAPI, LightGBM and SQLite; PostgreSQL supported."
              />
            </dl>
            <a href={REPO_URL} className="btn-secondary mt-6 min-h-[44px]">
              View the source on GitHub
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function Fact({ term, desc }: { term: string; desc: string }) {
  return (
    <div>
      <dt className="font-semibold">{term}</dt>
      <dd className="text-ink-soft">{desc}</dd>
    </div>
  );
}
