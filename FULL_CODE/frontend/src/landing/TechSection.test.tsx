import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProofSection } from "./TechSection";

describe("R1 landing evidence", () => {
  it("links to the submission repository and labels development results", () => {
    render(<ProofSection />);
    expect(
      screen
        .getByRole("link", { name: "View the source on GitHub" })
        .getAttribute("href"),
    ).toBe("https://github.com/venkatasatwik20/stocksentry-r1");
    expect(screen.getByText("52.02%")).toBeTruthy();
    expect(screen.getByText("14,000")).toBeTruthy();
    expect(screen.getByText(/Hidden test score is not yet known/)).toBeTruthy();
  });
});
