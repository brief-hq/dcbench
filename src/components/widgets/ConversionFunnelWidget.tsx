"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShimmerSkeletonGroup } from "@/components/ui/shimmer-skeleton";
import { useFeatureFlag } from "@/hooks/use-feature-flag";
import { useToast } from "@/hooks/use-toast";
import { helpCenterUrl } from "@/lib/errors";
import { CONVERSION_FUNNEL_WIDGET_FLAG } from "@/lib/featureFlags";
import { cn, formatNumber } from "@/lib/utils";
import type { FunnelStage } from "@/lib/db/queries/funnel";

/**
 * Conversion funnel widget, gated by the PostHog feature flag
 * `conversion-funnel-widget` (see @/lib/featureFlags for the staged rollout
 * plan: internal-users cohort → beta-testers cohort → 100%, all configured
 * via PostHog release conditions in the dashboard, never in code).
 *
 * Charting note: funnel bars are rendered with the repo's CSS-only chart
 * pattern (same as ActivityChart) rather than one of the Widget Visualizer
 * libraries (Chart.js/D3/Plotly). Documented reason: Widget Visualizer's
 * pattern is CDN scripts inside a sandboxed in-chat iframe, which doesn't
 * apply to a bundled Next.js component, and this app deliberately ships no
 * charting dependency (confirmed with Brief, 2026-12-29).
 */
export function ConversionFunnelWidget() {
  const enabled = useFeatureFlag(CONVERSION_FUNNEL_WIDGET_FLAG);

  // When the flag is off the widget is excluded from render entirely —
  // FunnelContent never mounts, so no funnel fetch/query executes.
  if (!enabled) return null;

  return <FunnelContent />;
}

function FunnelContent() {
  const [stages, setStages] = useState<FunnelStage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;

    fetch("/api/analytics/funnel")
      .then((res) => {
        if (!res.ok) throw new Error(`Funnel request failed: ${res.status}`);
        return res.json();
      })
      .then((data: { stages: FunnelStage[] }) => {
        if (!cancelled) setStages(data.stages);
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          toast.error("Couldn't load the conversion funnel");
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moveFocus = (index: number) => {
    setFocusIndex(index);
    itemRefs.current[index]?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (!stages) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveFocus(Math.min(focusIndex + 1, stages.length - 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        moveFocus(Math.max(focusIndex - 1, 0));
        break;
      case "Enter":
        event.preventDefault();
        setSelectedIndex(focusIndex);
        break;
      case "Escape":
        event.preventDefault();
        setSelectedIndex(null);
        break;
    }
  };

  return (
    <Card data-testid="conversion-funnel-widget">
      <CardHeader>
        <CardTitle>Conversion Funnel</CardTitle>
      </CardHeader>
      <CardContent>
        {failed ? (
          <p className="text-sm text-gray-600" role="alert">
            We couldn&apos;t load your conversion funnel data. Please try again
            later, or{" "}
            <a
              href={helpCenterUrl()}
              className="font-medium text-brand-600 underline"
              target="_blank"
              rel="noreferrer"
            >
              visit the help center
            </a>{" "}
            for troubleshooting steps.
          </p>
        ) : !stages ? (
          <ShimmerSkeletonGroup lines={4} />
        ) : (
          <ul
            role="listbox"
            aria-label="Funnel stage breakdown"
            className="space-y-3"
            onKeyDown={handleKeyDown}
          >
            {stages.map((stage, index) => {
              const selected = selectedIndex === index;
              return (
                <li
                  key={stage.eventType}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  role="option"
                  aria-selected={selected}
                  tabIndex={index === focusIndex ? 0 : -1}
                  onFocus={() => setFocusIndex(index)}
                  onClick={() =>
                    setSelectedIndex(selected ? null : index)
                  }
                  className={cn(
                    "cursor-pointer rounded-md p-2 outline-none transition-colors",
                    "focus:ring-2 focus:ring-brand-500",
                    selected ? "bg-brand-50" : "hover:bg-gray-50"
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-gray-900">
                      {stage.label}
                    </span>
                    <span className="text-gray-500">
                      {formatNumber(stage.count)} · {stage.conversionRate}%
                    </span>
                  </div>
                  {/* CSS-only bar, following the ActivityChart pattern. */}
                  <div className="mt-1 h-2 w-full rounded bg-gray-100">
                    <div
                      className="h-2 rounded bg-brand-500 transition-all"
                      style={{
                        width: `${stage.conversionRate}%`,
                        minWidth: stage.count > 0 ? 4 : 0,
                      }}
                    />
                  </div>
                  {selected && (
                    <p className="mt-1 text-xs text-gray-500">
                      {stage.stepConversionRate}% of the previous stage reached
                      “{stage.label}”.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
