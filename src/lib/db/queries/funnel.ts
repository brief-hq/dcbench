import { and, count, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema";

/**
 * Conversion funnel stages, in order. Each stage maps to an analytics
 * event type already tracked in `analytics_events`.
 */
export const FUNNEL_STAGES = [
  { eventType: "page_view", label: "Visited" },
  { eventType: "login", label: "Signed in" },
  { eventType: "feature_used", label: "Activated" },
  { eventType: "api_call", label: "Integrated" },
] as const;

export interface FunnelStage {
  eventType: string;
  label: string;
  count: number;
  /** Percentage of the first stage's count that reached this stage. */
  conversionRate: number;
  /** Percentage of the previous stage's count that reached this stage. */
  stepConversionRate: number;
}

export interface FunnelFilters {
  teamId?: string;
  startDate?: Date;
  endDate?: Date;
}

function roundRate(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Pure funnel computation: turns per-event-type counts into ordered stages
 * with overall and step-by-step conversion rates.
 */
export function computeFunnel(
  countsByEventType: Partial<Record<string, number>>
): FunnelStage[] {
  const firstCount = countsByEventType[FUNNEL_STAGES[0].eventType] ?? 0;
  let previousCount = 0;

  return FUNNEL_STAGES.map((stage, index) => {
    const total = countsByEventType[stage.eventType] ?? 0;
    const conversionRate =
      index === 0
        ? total > 0
          ? 100
          : 0
        : firstCount > 0
          ? roundRate((total / firstCount) * 100)
          : 0;
    const stepConversionRate =
      index === 0
        ? conversionRate
        : previousCount > 0
          ? roundRate((total / previousCount) * 100)
          : 0;
    previousCount = total;

    return {
      eventType: stage.eventType,
      label: stage.label,
      count: total,
      conversionRate,
      stepConversionRate,
    };
  });
}

/**
 * Loads funnel stage counts via the Drizzle query builder (no raw SQL,
 * per D-17) and computes conversion rates.
 */
export async function getFunnelData(
  filters: FunnelFilters = {}
): Promise<FunnelStage[]> {
  const stageEventTypes = FUNNEL_STAGES.map((s) => s.eventType);
  const conditions = [inArray(analyticsEvents.eventType, stageEventTypes)];

  if (filters.teamId) {
    conditions.push(eq(analyticsEvents.teamId, filters.teamId));
  }
  if (filters.startDate) {
    conditions.push(gte(analyticsEvents.createdAt, filters.startDate));
  }
  if (filters.endDate) {
    conditions.push(lte(analyticsEvents.createdAt, filters.endDate));
  }

  const rows = await db
    .select({
      eventType: analyticsEvents.eventType,
      total: count(),
    })
    .from(analyticsEvents)
    .where(and(...conditions))
    .groupBy(analyticsEvents.eventType);

  return computeFunnel(
    Object.fromEntries(rows.map((row) => [row.eventType, row.total]))
  );
}
