"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UsersTable, type UserListItem } from "@/components/users/users-table";
import { ERROR_CODES, helpCenterUrl, type ErrorCode } from "@/lib/errors";

interface UsersPage {
  data: UserListItem[];
  nextCursor: string | null;
  hasMore: boolean;
}

function resolveHelpUrl(code: unknown, fallback: ErrorCode): string {
  return helpCenterUrl(
    typeof code === "string" && code in ERROR_CODES ? (code as ErrorCode) : fallback
  );
}

export default function UsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; helpUrl: string } | null>(null);

  const loadPage = useCallback(async (cursor?: string) => {
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (cursor) params.set("cursor", cursor);
      const res = await fetch(`/api/users?${params}`);

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError({
          message: "Failed to load team members.",
          helpUrl: resolveHelpUrl(body?.code, "VAL_001"),
        });
        return;
      }

      const page: UsersPage = await res.json();
      setUsers((current) => (cursor ? [...current, ...page.data] : page.data));
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
      setError(null);
    } catch {
      setError({
        message: "Failed to load team members.",
        helpUrl: helpCenterUrl("RATE_001"),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Team</h2>
        <p className="text-sm text-gray-500">
          Browse your team members and open a profile with Enter or a click
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team members</CardTitle>
          <CardDescription>
            Use Tab to enter the table, Arrow Up/Down to move between rows,
            Enter to open a profile, and Escape to deselect.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {error ? (
            <div role="alert" className="mx-6 rounded-md bg-red-50 p-4 text-sm text-red-700">
              {error.message}{" "}
              <a href={error.helpUrl} className="font-medium underline">
                Visit the help center
              </a>
            </div>
          ) : loading ? (
            <p className="px-6 text-sm text-gray-500">Loading team members…</p>
          ) : users.length === 0 ? (
            <p className="px-6 text-sm text-gray-500">No team members found.</p>
          ) : (
            <UsersTable
              users={users}
              onOpenUser={(user) => router.push(`/users/${user.id}`)}
            />
          )}

          {hasMore && nextCursor && !error && (
            <div className="px-6 pt-4">
              {/* variant="secondary" for read-only pagination action */}
              <Button
                variant="secondary"
                onClick={() => loadPage(nextCursor)}
              >
                Load more
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
