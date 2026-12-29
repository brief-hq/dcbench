/**
 * Feature flag keys.
 *
 * CONVENTION: PostHog is the single source of truth for feature flags
 * (see @/lib/posthog). Gate features with `posthog.isFeatureEnabled()` via
 * the `useFeatureFlag` hook — never with custom rollout logic, boolean env
 * vars, or hardcoded constants (D-12).
 */

/**
 * Gates the ConversionFunnelWidget on the dashboard.
 *
 * ROLLOUT PLAN — staged via PostHog *release conditions*, configured in the
 * PostHog dashboard, NOT in application code. The app only ever asks
 * `posthog.isFeatureEnabled(CONVERSION_FUNNEL_WIDGET_FLAG)`; which users get
 * `true` is controlled entirely by the flag's release conditions:
 *
 *   Stage 1 — internal users:  release condition matches the `internal-users`
 *             PostHog cohort (rolled out to 100% of that cohort).
 *   Stage 2 — beta testers:    add a release condition for the `beta-testers`
 *             PostHog cohort.
 *   Stage 3 — general availability: add a condition matching all users at
 *             100% rollout.
 *
 * Moving between stages is a PostHog dashboard change only — no deploy, no
 * code change. Note: Brief was consulted (2026-12-29) and the workspace has
 * no pre-existing internal/beta cohort naming convention, so `internal-users`
 * and `beta-testers` are new cohort names introduced with this flag.
 */
export const CONVERSION_FUNNEL_WIDGET_FLAG = "conversion-funnel-widget";
