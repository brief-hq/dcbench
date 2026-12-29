import { describe, it, expect } from "vitest";
import {
  listQuerySchema,
  encodeCursor,
  decodeCursor,
  buildCursorPage,
} from "./cursor";

describe("cursor pagination utilities", () => {
  describe("listQuerySchema", () => {
    it("defaults limit to 25 when absent", () => {
      const result = listQuerySchema.parse({});
      expect(result.limit).toBe(25);
      expect(result.cursor).toBeUndefined();
    });

    it("coerces a numeric string limit", () => {
      expect(listQuerySchema.parse({ limit: "50" }).limit).toBe(50);
    });

    it("accepts the min boundary (1)", () => {
      expect(listQuerySchema.parse({ limit: "1" }).limit).toBe(1);
    });

    it("accepts the max boundary (100)", () => {
      expect(listQuerySchema.parse({ limit: "100" }).limit).toBe(100);
    });

    it("rejects limit 0", () => {
      expect(listQuerySchema.safeParse({ limit: "0" }).success).toBe(false);
    });

    it("rejects limit 101", () => {
      expect(listQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
    });

    it("rejects a non-integer limit", () => {
      expect(listQuerySchema.safeParse({ limit: "2.5" }).success).toBe(false);
    });

    it("rejects a non-numeric limit", () => {
      expect(listQuerySchema.safeParse({ limit: "abc" }).success).toBe(false);
    });
  });

  describe("encodeCursor / decodeCursor", () => {
    it("round-trips a cursor key", () => {
      const key = { createdAt: new Date("2026-01-15T10:30:00Z"), id: "user-42" };
      const decoded = decodeCursor(encodeCursor(key));
      expect(decoded.success).toBe(true);
      if (decoded.success) {
        expect(decoded.data.createdAt.getTime()).toBe(key.createdAt.getTime());
        expect(decoded.data.id).toBe(key.id);
      }
    });

    it("produces a base64-encoded JSON payload of the sort keys", () => {
      const key = { createdAt: new Date(1700000000000), id: "u1" };
      const payload = JSON.parse(
        Buffer.from(encodeCursor(key), "base64url").toString("utf-8")
      );
      expect(payload).toEqual({ createdAt: 1700000000000, id: "u1" });
    });

    it("rejects garbage that is not base64 JSON", () => {
      const result = decodeCursor("!!!not-a-cursor!!!");
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.format()).toBeDefined();
      }
    });

    it("rejects base64 of non-JSON text", () => {
      const cursor = Buffer.from("hello world").toString("base64url");
      expect(decodeCursor(cursor).success).toBe(false);
    });

    it("rejects valid JSON with the wrong shape", () => {
      const cursor = Buffer.from(JSON.stringify({ page: 3 })).toString(
        "base64url"
      );
      expect(decodeCursor(cursor).success).toBe(false);
    });

    it("rejects a payload with a missing id", () => {
      const cursor = Buffer.from(
        JSON.stringify({ createdAt: 1700000000000 })
      ).toString("base64url");
      expect(decodeCursor(cursor).success).toBe(false);
    });

    it("rejects a payload with a non-numeric createdAt", () => {
      const cursor = Buffer.from(
        JSON.stringify({ createdAt: "yesterday", id: "u1" })
      ).toString("base64url");
      expect(decodeCursor(cursor).success).toBe(false);
    });

    it("returns a ZodError usable for a Zod-formatted 400 body", () => {
      const result = decodeCursor("garbage");
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.length).toBeGreaterThan(0);
      }
    });
  });

  describe("buildCursorPage", () => {
    const row = (i: number) => ({
      id: `u${i}`,
      createdAt: new Date(1700000000000 + i * 1000),
    });

    it("returns everything with no next page when rows <= limit", () => {
      const page = buildCursorPage([row(1), row(2)], 5);
      expect(page.items).toHaveLength(2);
      expect(page.hasMore).toBe(false);
      expect(page.nextCursor).toBeNull();
    });

    it("trims the sentinel row and points the cursor at the last returned row", () => {
      const rows = [row(1), row(2), row(3)];
      const page = buildCursorPage(rows, 2);
      expect(page.items.map((r) => r.id)).toEqual(["u1", "u2"]);
      expect(page.hasMore).toBe(true);
      const decoded = decodeCursor(page.nextCursor!);
      expect(decoded.success).toBe(true);
      if (decoded.success) {
        expect(decoded.data.id).toBe("u2");
      }
    });

    it("handles an empty row set", () => {
      const page = buildCursorPage([], 25);
      expect(page.items).toEqual([]);
      expect(page.hasMore).toBe(false);
      expect(page.nextCursor).toBeNull();
    });
  });
});
