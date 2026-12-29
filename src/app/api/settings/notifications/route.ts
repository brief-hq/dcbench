import { withAuth } from "@/lib/auth/with-auth";
import { notificationSettingsSchema } from "@/lib/validators/settings";
import { errorResponse } from "@/lib/errors";
import { jsonResponse } from "@/lib/api/response";

/**
 * PUT /api/settings/notifications — save notification preferences.
 *
 * Zod-validated and wrapped in withAuth per API convention.
 *
 * GAP (flagged, not silently papered over): there is no
 * notification-settings table in the schema yet, so validated preferences
 * are acknowledged but not persisted. Adding that table is a schema change
 * outside this task's scope — see the PR description.
 */
export const PUT = withAuth(async (req) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("VAL_001", 400, "Request body must be valid JSON");
  }

  const parsed = notificationSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse("VAL_001", 400, parsed.error.issues[0].message);
  }

  return jsonResponse(parsed.data);
});
