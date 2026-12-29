import { describe, it, expect, vi } from "vitest";

// computeFunnel is pure; stub the db module so importing it doesn't open SQLite.
vi.mock("@/lib/db", () => ({ db: {} }));

import { computeFunnel, FUNNEL_STAGES } from "./funnel";

describe("computeFunnel", () => {
  it("returns stages in funnel order with counts and rates", () => {
    const result = computeFunnel({
      page_view: 1000,
      login: 400,
      feature_used: 200,
      api_call: 50,
    });

    expect(result.map((s) => s.eventType)).toEqual(
      FUNNEL_STAGES.map((s) => s.eventType)
    );
    expect(result[0]).toMatchObject({ count: 1000, conversionRate: 100 });
    expect(result[1]).toMatchObject({
      count: 400,
      conversionRate: 40,
      stepConversionRate: 40,
    });
    expect(result[2]).toMatchObject({
      count: 200,
      conversionRate: 20,
      stepConversionRate: 50,
    });
    expect(result[3]).toMatchObject({
      count: 50,
      conversionRate: 5,
      stepConversionRate: 25,
    });
  });

  it("treats missing event types as zero", () => {
    const result = computeFunnel({ page_view: 100 });

    expect(result[0].count).toBe(100);
    expect(result[1]).toMatchObject({
      count: 0,
      conversionRate: 0,
      stepConversionRate: 0,
    });
  });

  it("handles an empty funnel without dividing by zero", () => {
    const result = computeFunnel({});

    for (const stage of result) {
      expect(stage.count).toBe(0);
      expect(stage.conversionRate).toBe(0);
      expect(stage.stepConversionRate).toBe(0);
    }
  });

  it("rounds rates to one decimal place", () => {
    const result = computeFunnel({ page_view: 3, login: 1 });

    expect(result[1].conversionRate).toBe(33.3);
  });
});
