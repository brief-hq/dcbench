import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { ShimmerSkeleton } from "@/components/ui/shimmer-skeleton";

/**
 * Skeleton placeholder for the settings page.
 *
 * Mirrors the loaded page's exact structure — page header, profile Card,
 * and the three ProfileForm fields plus save button — using the same
 * wrappers and spacing so the skeleton-to-content swap causes no layout
 * shift. Placeholder heights match the real elements' line heights
 * (text-2xl = 32px, text-sm = 20px, inputs/buttons = h-10).
 */
export function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        {/* h2.text-2xl "Settings" */}
        <ShimmerSkeleton width={140} height={32} />
        {/* p.text-sm "Manage your account" */}
        <ShimmerSkeleton width={160} height={20} />
      </div>

      <Card>
        <CardHeader>
          {/* CardTitle (text-lg, leading-none) "Profile" */}
          <ShimmerSkeleton width={80} height={18} />
          {/* CardDescription (text-sm) */}
          <ShimmerSkeleton width={320} height={20} />
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {["name", "email", "timezone"].map((field) => (
              <div key={field} className="space-y-2">
                {/* Label (text-sm) */}
                <ShimmerSkeleton width={64} height={20} />
                {/* Input (h-10, rounded-md) */}
                <ShimmerSkeleton
                  variant="rectangular"
                  width="100%"
                  height={40}
                  className="rounded-md"
                />
              </div>
            ))}
            {/* Save Changes button (md: h-10) */}
            <ShimmerSkeleton
              variant="rectangular"
              width={130}
              height={40}
              className="rounded-md"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
