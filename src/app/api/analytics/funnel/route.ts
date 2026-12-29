import { withAuth } from "@/lib/auth/with-auth";
import { funnelQuerySchema } from "@/lib/validators/analytics";
import { getFunnelData } from "@/lib/db/queries/funnel";
import { errorResponse } from "@/lib/errors";
import { jsonResponse } from "@/lib/api/response";

/**
 * GET /api/analytics/funnel — conversion funnel stage counts and rates.
 *
 * Backs the flag-gated ConversionFunnelWidget. Request params are validated
 * with Zod and the route is wrapped in withAuth per convention (D-14); data
 * access goes through the Drizzle query builder only (D-17).
 */
export const GET = withAuth(async (req, { user }) => {
  const url = new URL(req.url);

  const parsed = funnelQuerySchema.safeParse({
    startDate: url.searchParams.get("startDate") || undefined,
    endDate: url.searchParams.get("endDate") || undefined,
  });

  if (!parsed.success) {
    return errorResponse("VAL_001", 400);
  }

  const stages = await getFunnelData({
    teamId: user.teamId ?? undefined,
    startDate: parsed.data.startDate,
    endDate: parsed.data.endDate,
  });

  return jsonResponse({ stages });
});
