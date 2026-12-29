"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ERROR_CODES, helpCenterUrl, type ErrorCode } from "@/lib/errors";
import type { User } from "@/types/user";

type UserProfile = Pick<
  User,
  "id" | "name" | "email" | "role" | "avatarUrl" | "createdAt"
>;

function resolveHelpUrl(code: unknown, fallback: ErrorCode): string {
  return helpCenterUrl(
    typeof code === "string" && code in ERROR_CODES ? (code as ErrorCode) : fallback
  );
}

export default function UserProfilePage({ params }: { params: { id: string } }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; helpUrl: string } | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const res = await fetch(`/api/users/${params.id}`);

        if (!res.ok) {
          const body = await res.json().catch(() => null);
          if (!cancelled) {
            setError({
              message: "Failed to load this user's profile.",
              helpUrl: resolveHelpUrl(body?.code, "USR_001"),
            });
          }
          return;
        }

        const profile: UserProfile = await res.json();
        if (!cancelled) {
          setUser(profile);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError({
            message: "Failed to load this user's profile.",
            helpUrl: helpCenterUrl("USR_001"),
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/users"
          className="text-sm font-medium text-brand-600 hover:text-brand-700"
        >
          ← Back to team
        </Link>
      </div>

      {error ? (
        <div role="alert" className="rounded-md bg-red-50 p-4 text-sm text-red-700">
          {error.message}{" "}
          <a href={error.helpUrl} className="font-medium underline">
            Visit the help center
          </a>
        </div>
      ) : loading ? (
        <p className="text-sm text-gray-500">Loading profile…</p>
      ) : user ? (
        <Card>
          <CardHeader>
            <CardTitle>{user.name}</CardTitle>
            <CardDescription>{user.email}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">Role</span>
              <Badge variant={user.role === "admin" ? "default" : "neutral"}>
                {user.role}
              </Badge>
            </div>
            <p className="text-sm text-gray-600">
              Joined {format(new Date(user.createdAt), "MMMM d, yyyy")}
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
