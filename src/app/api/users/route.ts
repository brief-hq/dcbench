import { NextRequest } from "next/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { and, asc, eq, gt, or } from "drizzle-orm";
import { withAuth, requireRole } from "@/lib/auth/with-auth";
import { createUserSchema } from "@/lib/validators/user";
import { errorResponse, createErrorResponse, type ErrorCode } from "@/lib/errors";
import { jsonResponse, createdResponse } from "@/lib/api/response";
import {
  listQuerySchema,
  decodeCursor,
  buildCursorPage,
  type CursorKey,
} from "@/lib/pagination/cursor";

function validationErrorResponse(code: ErrorCode, error: z.ZodError) {
  return Response.json(
    { ...createErrorResponse(code), validation: error.format() },
    { status: 400 }
  );
}

/**
 * GET /api/users — list team members, cursor-paginated.
 *
 * Query params: `limit` (1–100, default 25) and `cursor` (opaque, from a
 * previous response's nextCursor). Rows are keyset-paginated on
 * (createdAt asc, id asc) so pages stay stable under concurrent writes.
 */
export const GET = withAuth(async (req, { user }) => {
  const searchParams = new URL(req.url).searchParams;
  const query = listQuerySchema.safeParse({
    limit: searchParams.get("limit") ?? undefined,
    cursor: searchParams.get("cursor") ?? undefined,
  });

  if (!query.success) {
    return validationErrorResponse("VAL_001", query.error);
  }

  const { limit, cursor } = query.data;

  let cursorKey: CursorKey | null = null;
  if (cursor !== undefined) {
    const decoded = decodeCursor(cursor);
    if (!decoded.success) {
      return validationErrorResponse("VAL_002", decoded.error);
    }
    cursorKey = decoded.data;
  }

  const rows = await db
    .select()
    .from(users)
    .where(
      and(
        user.teamId ? eq(users.teamId, user.teamId) : undefined,
        cursorKey
          ? or(
              gt(users.createdAt, cursorKey.createdAt),
              and(
                eq(users.createdAt, cursorKey.createdAt),
                gt(users.id, cursorKey.id)
              )
            )
          : undefined
      )
    )
    .orderBy(asc(users.createdAt), asc(users.id))
    .limit(limit + 1);

  const { items, nextCursor, hasMore } = buildCursorPage(rows, limit);

  return jsonResponse({
    users: items.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      avatarUrl: u.avatarUrl,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
    })),
    nextCursor,
    hasMore,
  });
});

/**
 * POST /api/users — create a new team member.
 *
 * Requires admin role.
 */
export const POST = withAuth(async (req, { user }) => {
  const roleCheck = requireRole(user, "admin");
  if (roleCheck) return roleCheck;

  const body = await req.json();
  const parsed = createUserSchema.safeParse(body);

  if (!parsed.success) {
    return errorResponse("VAL_001", 400, parsed.error.issues[0].message);
  }

  const existing = await db.query.users.findFirst({
    where: eq(users.email, parsed.data.email),
  });

  if (existing) {
    return errorResponse("USR_002", 409);
  }

  const userId = nanoid();
  await db.insert(users).values({
    id: userId,
    email: parsed.data.email,
    name: parsed.data.name,
    role: parsed.data.role || "member",
    teamId: user.teamId,
    passwordHash: `hashed_${parsed.data.password}`,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  return createdResponse({
    id: userId,
    email: parsed.data.email,
    name: parsed.data.name,
    role: parsed.data.role || "member",
  });
});
