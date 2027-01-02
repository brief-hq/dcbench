"use client";

import { useEffect, useState } from "react";
import { posthog } from "@/lib/posthog";

/**
 * Feature flag hook — wraps PostHog's `isFeatureEnabled`.
 */
export function useFeatureFlag(flagKey: string): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const check = () => {
      const result = posthog.isFeatureEnabled(flagKey);
      setEnabled(result ?? false);
    };

    check();
    posthog.onFeatureFlags(check);
  }, [flagKey]);

  return enabled;
}
