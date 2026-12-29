import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { withAuth } from "@/lib/auth/with-auth";
import { profileSettingsSchema } from "@/lib/validators/settings";
import { errorResponse } from "@/lib/errors";
import { jsonResponse } from "@/lib/api/response";

/**
 * PUT /api/settings/profile — save the authenticated user's profile settings.
 *
 * Zod-validated and wrapped in withAuth per API convention. Always updates
 * the session user's own row; there is no cross-user update here.
 *
 * Note: `timezone` is validated but not persisted — the users table has no
 * timezone column yet. Flagged in the PR rather than adding an unrelated
 * schema migration.
 */
export const PUT = withAuth(async (req, { user }) => {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorResponse("VAL_001", 400, "Request body must be valid JSON");
  }

  const parsed = profileSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse("VAL_001", 400, parsed.error.issues[0].message);
  }

  const emailTakenByOther = await db.query.users.findFirst({
    where: and(eq(users.email, parsed.data.email), ne(users.id, user.id)),
  });
  if (emailTakenByOther) {
    return errorResponse("USR_002", 409);
  }

  await db
    .update(users)
    .set({
      name: parsed.data.name,
      email: parsed.data.email,
      ...(parsed.data.avatarUrl !== undefined
        ? { avatarUrl: parsed.data.avatarUrl }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  return jsonResponse(parsed.data);
});
