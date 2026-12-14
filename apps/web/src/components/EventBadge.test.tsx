import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { EventBadge } from "./EventBadge";

describe("EventBadge", () => {
  it("renders event type label and cancelled badge when cancelled", () => {
    render(<EventBadge type="CUP" cancelled />);
    expect(screen.getByText("Cup Game")).toBeTruthy();
    expect(screen.getByText("Cancelled")).toBeTruthy();
  });

  it("renders training label without cancelled badge", () => {
    render(<EventBadge type="TRAINING" />);
    expect(screen.getByText("Training")).toBeTruthy();
    expect(screen.queryByText("Cancelled")).toBeNull();
  });
});
