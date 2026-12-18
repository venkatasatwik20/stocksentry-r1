/** @type {import('tailwindcss').Config} */
// STOCKSENTRY design tokens: midnight navy on warm stone. Semantic names keep the
// navigation, brand and data visualizations consistent.
// Every text colour below keeps 4.5:1 or more on both `surface` and `paper`.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // The top navigation and brand; sampled from the supplied navy swatch.
        ledger: {
          DEFAULT: "#141C33",
          700: "#202A43",
          600: "#303D5A",
          300: "#C3CCE4",
        },
        "nav-accent": "#F6A12A",
        paper: "#EDE7DB", // canvas behind panels (warm stone)
        surface: "#FBF9F5", // panels, tables, dialogs
        line: { DEFAULT: "#DDD5C6", strong: "#C2B8A6" },
        ink: { DEFAULT: "#111A33", soft: "#454C63", faint: "#5A6074" },
        brand: { DEFAULT: "#141C33", dark: "#0D1324", tint: "#E1E6F3" },
        // Status colours. amber.DEFAULT is the text tone; amber.fill only for marks and bars.
        amber: {
          DEFAULT: "#87500F",
          fill: "#B97A22",
          tint: "#F5E8D0",
          line: "#E0C28E",
        },
        critical: { DEFAULT: "#A1342A", tint: "#F6E2DE", line: "#E3B0A8" },
        info: { DEFAULT: "#1D615C", tint: "#DCECE9" },
        ok: { DEFAULT: "#2E6A3E", tint: "#E0EDE2" },
      },
      fontFamily: {
        sans: [
          '"Familjen Grotesk Variable"',
          "system-ui",
          "Segoe UI",
          "sans-serif",
        ],
        mono: ['"IBM Plex Mono"', "ui-monospace", "Consolas", "monospace"],
        display: ['"Familjen Grotesk Variable"', "system-ui", "sans-serif"],
      },
      fontSize: {
        // Dense data UI: 15px body, 13px for labels and meta (never smaller).
        xs: ["0.8125rem", { lineHeight: "1.125rem" }],
        sm: ["0.8125rem", { lineHeight: "1.25rem" }],
        base: ["0.9375rem", { lineHeight: "1.4rem" }],
        md: ["1rem", { lineHeight: "1.5rem" }],
        lg: ["1.25rem", { lineHeight: "1.75rem" }],
        xl: ["1.625rem", { lineHeight: "2rem" }],
        "2xl": ["2rem", { lineHeight: "2.375rem" }],
      },
      borderRadius: { DEFAULT: "4px", sm: "3px", md: "6px", lg: "8px" },
      boxShadow: {
        drawer: "-12px 0 32px rgba(6, 22, 70, 0.14)",
        pop: "0 8px 24px rgba(6, 22, 70, 0.14)",
        lift: "0 2px 0 rgba(6, 22, 70, 0.06)",
      },
      transitionTimingFunction: { ui: "cubic-bezier(.2,.8,.2,1)" },
    },
  },
  plugins: [],
};
