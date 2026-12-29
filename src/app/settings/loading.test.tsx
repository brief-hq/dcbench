import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import SettingsLoading from "./loading";

describe("SettingsLoading", () => {
  it("should render skeleton placeholders instead of a blank page", () => {
    render(<SettingsLoading />);
    const skeletons = screen.getAllByRole("status");
    expect(skeletons.length).toBeGreaterThan(0);
  });

  it("should use ShimmerSkeleton, not PulseLoader or spinner text", () => {
    const { container } = render(<SettingsLoading />);
    screen.getAllByRole("status").forEach((skeleton) => {
      expect(skeleton.className).toContain("animate-shimmer");
    });
    expect(container.querySelector(".animate-ping")).toBeNull();
    expect(screen.queryByText(/loading/i)).toBeNull();
  });
});
