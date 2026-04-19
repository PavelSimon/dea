import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LatestCard } from "./LatestCard.js";

describe("LatestCard", () => {
  it("renders fresh data without the stale state", () => {
    const now = new Date("2026-04-19T20:00:00Z").getTime();
    const ts = new Date(now - 4_000).toISOString();
    render(<LatestCard metric="power_w" ts={ts} value={423.5} now={now} />);
    const card = screen.getByTestId("card-power_w");
    expect(card.dataset.stale).toBe("false");
    expect(card).not.toHaveClass("stale");
    expect(card).toHaveTextContent("423.5 W");
    expect(card).toHaveTextContent("updated 4s ago");
  });

  it("renders stale state when the reading is older than 30s", () => {
    const now = new Date("2026-04-19T20:00:00Z").getTime();
    const ts = new Date(now - 45_000).toISOString();
    render(<LatestCard metric="power_w" ts={ts} value={100} now={now} />);
    const card = screen.getByTestId("card-power_w");
    expect(card.dataset.stale).toBe("true");
    expect(card).toHaveClass("stale");
    expect(card).toHaveTextContent("updated 45s ago");
  });

  it("renders stale state when there is no timestamp at all", () => {
    render(<LatestCard metric="power_w" ts={null} value={null} now={Date.now()} />);
    const card = screen.getByTestId("card-power_w");
    expect(card.dataset.stale).toBe("true");
    expect(card).toHaveTextContent("—");
    expect(card).toHaveTextContent("no data");
  });
});
