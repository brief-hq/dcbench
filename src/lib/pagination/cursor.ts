import { z } from "zod";

/**
 * Cursor-based (keyset) pagination utilities for list endpoints.
 *
 * The cursor is an opaque base64url-encoded JSON payload of the last row's
 * sort keys: { createdAt: <epoch ms>, id: <string> }. `id` is the tiebreaker
 * because `createdAt` has second granularity in SQLite, so ties are common.
 *
 * Offset/page-number pagination is intentionally not supported — list
 * endpoints are cursor-based only (standing product decision).
 */

export const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().optional(),
});

export type ListQueryParams = z.infer<typeof listQuerySchema>;

export const cursorPayloadSchema = z.object({
  createdAt: z.number().int().nonnegative(),
  id: z.string().min(1),
});

export interface CursorKey {
  createdAt: Date;
  id: string;
}

export type DecodeCursorResult =
  | { success: true; data: CursorKey }
  | { success: false; error: z.ZodError };

export function encodeCursor(key: CursorKey): string {
  return Buffer.from(
    JSON.stringify({ createdAt: key.createdAt.getTime(), id: key.id })
  ).toString("base64url");
}

export function decodeCursor(cursor: string): DecodeCursorResult {
  let payload: unknown = null;
  try {
    payload = JSON.parse(Buffer.from(cursor, "base64url").toString("utf-8"));
  } catch {
    // Not base64-encoded JSON; safeParse(null) below yields the Zod error.
  }

  const parsed = cursorPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, error: parsed.error };
  }

  return {
    success: true,
    data: { createdAt: new Date(parsed.data.createdAt), id: parsed.data.id },
  };
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

/**
 * Builds a page from `limit + 1` fetched rows: the extra row only signals
 * that a next page exists and is not returned to the client.
 */
export function buildCursorPage<T extends { createdAt: Date; id: string }>(
  rows: T[],
  limit: number
): CursorPage<T> {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];

  return {
    items,
    nextCursor: hasMore && last ? encodeCursor(last) : null,
    hasMore,
  };
}
