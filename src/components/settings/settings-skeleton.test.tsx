import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SettingsSkeleton } from "./settings-skeleton";

describe("SettingsSkeleton", () => {
  it("should render only ShimmerSkeleton placeholders", () => {
    const { container } = render(<SettingsSkeleton />);
    const skeletons = screen.getAllByRole("status");
    expect(skeletons.length).toBeGreaterThan(0);
    skeletons.forEach((skeleton) => {
      expect(skeleton).toHaveAttribute("aria-label", "Loading");
      expect(skeleton.className).toContain("animate-shimmer");
    });
    // PulseLoader is deprecated and must not appear
    expect(container.querySelector(".animate-ping")).toBeNull();
  });

  it("should mirror the settings page structure", () => {
    const { container } = render(<SettingsSkeleton />);
    // Same outer wrapper as the real page
    expect(container.firstElementChild?.className).toContain("space-y-6");
    // Page header: title + subtitle placeholders
    // Card header: title + description placeholders
    // Form: 3 fields (label + input) + save button
    const skeletons = screen.getAllByRole("status");
    expect(skeletons).toHaveLength(11);
  });

  it("should mirror form control geometry to avoid layout shift", () => {
    render(<SettingsSkeleton />);
    const skeletons = screen.getAllByRole("status");
    // Inputs are h-10 (40px) full-width in the real form
    const inputPlaceholders = skeletons.filter(
      (s) => s.style.height === "40px" && s.style.width === "100%"
    );
    expect(inputPlaceholders).toHaveLength(3);
    // Save button is h-10 (40px) as well
    const buttonPlaceholders = skeletons.filter(
      (s) => s.style.height === "40px" && s.style.width === "130px"
    );
    expect(buttonPlaceholders).toHaveLength(1);
  });

  it("should render field rows with the form's label/input spacing", () => {
    const { container } = render(<SettingsSkeleton />);
    const fieldRows = container.querySelectorAll(".space-y-4 > .space-y-2");
    expect(fieldRows).toHaveLength(3);
  });
});
