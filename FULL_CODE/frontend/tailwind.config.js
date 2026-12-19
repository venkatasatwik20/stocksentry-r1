/** @type {import('tailwindcss').Config} */
// StockSentry design tokens: navy on white with a signal-orange action colour (Taste Skill
// palette "white-navy-tab", Red Hat type), adapted for dense data screens. Semantic names, so components never hard-code hex values.
// Every text colour below keeps 4.5:1 or more on both `surface` and `paper`.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Top bar and dark bands.
        ledger: { DEFAULT: "#141C33", 700: "#26325A", 600: "#2E3B61", 300: "#B7BED0" },
        paper: "#F4F4F2", // app ground
        surface: "#FFFFFF", // panels, tables, dialogs
        line: { DEFAULT: "#E6E5E0", strong: "#CFCDC6" },
        ink: { DEFAULT: "#1F2B4D", soft: "#4A5470", faint: "#5F6680" },
        // Navy: links, selected states, emphasis.
        brand: { DEFAULT: "#1F2B4D", dark: "#141C33", tint: "#FEF0DD" },
        // Signal orange: the one action colour (navy text on it).
        signal: { DEFAULT: "#F7941D", dark: "#E07F0A", tint: "#FEF0DD" },
        // Status colours. amber.DEFAULT is the text tone; amber.fill only for marks and bars.
        amber: { DEFAULT: "#845300", fill: "#D9A21B", tint: "#FBF0CF", line: "#EBCF85" },
        critical: { DEFAULT: "#B4312A", tint: "#FBE4E1", line: "#EFB7B1" },
        info: { DEFAULT: "#1E6A72", tint: "#DDEEEF" },
        ok: { DEFAULT: "#2F7045", tint: "#E1F0E5" },
      },
      fontFamily: {
        sans: ['"Red Hat Text Variable"', "system-ui", "Segoe UI", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "Consolas", "monospace"],
        display: ['"Red Hat Display Variable"', "system-ui", "sans-serif"],
      },
      fontSize: {
        // Dense data UI: 15px body, 13px for labels and meta (never smaller).
        xs: ["0.8125rem", { lineHeight: "1.125rem" }],
        sm: ["0.8125rem", { lineHeight: "1.25rem" }],
        base: ["0.9375rem", { lineHeight: "1.45rem" }],
        md: ["1.0625rem", { lineHeight: "1.5rem" }],
        lg: ["1.25rem", { lineHeight: "1.75rem" }],
        xl: ["1.75rem", { lineHeight: "2.125rem" }],
        "2xl": ["2.25rem", { lineHeight: "2.625rem" }],
      },
      borderRadius: { DEFAULT: "8px", sm: "6px", md: "12px", lg: "16px" },
      boxShadow: {
        drawer: "-16px 0 40px rgba(20, 28, 51, 0.16)",
        pop: "0 12px 32px rgba(20, 28, 51, 0.14)",
        lift: "0 1px 2px rgba(20, 28, 51, 0.06)",
      },
      transitionTimingFunction: { ui: "cubic-bezier(.2,.8,.2,1)" },
    },
  },
  plugins: [],
};
