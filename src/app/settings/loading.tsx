import { SettingsSkeleton } from "@/components/settings/settings-skeleton";

/**
 * Settings loading state.
 *
 * Shown by the App Router while the settings route segment renders,
 * replacing the blank page with skeleton placeholders that mirror the
 * loaded content (same mechanism as the dashboard's loading.tsx, but
 * using the design system's ShimmerSkeleton — PulseLoader is deprecated).
 */
export default function SettingsLoading() {
  return <SettingsSkeleton />;
}
