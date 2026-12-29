"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useRovingTabIndex } from "@/hooks/use-roving-tab-index";
import { useToast } from "@/hooks/use-toast";
import { helpCenterUrl } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { User } from "@/types/user";

export function UsersTable() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;

    fetch("/api/users")
      .then((res) => {
        if (!res.ok) throw new Error(`request failed: ${res.status}`);
        return res.json();
      })
      .then((body) => {
        if (!cancelled) setUsers(body.data ?? []);
      })
      .catch(() => {
        if (cancelled) return;
        setUsers([]);
        toast.error(
          `Could not load team members. Get help: ${helpCenterUrl()}`
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep keyboard activation identical to the pre-existing mouse behavior:
  // profiles are hash-routed off the users page.
  const openProfile = (user: User) => {
    window.location.hash = user.id;
  };

  const { getItemProps } = useRovingTabIndex<HTMLTableRowElement>({
    itemCount: users.length,
    onActivate: (index) => openProfile(users[index]),
    onDismiss: () => setSelectedIndex(null),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Team Members</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-gray-500">Loading users...</p>
        ) : (
          <table
            role="grid"
            aria-label="Team Members"
            className="w-full text-left text-sm"
          >
            <thead>
              <tr
                role="row"
                className="border-b border-gray-200 text-xs uppercase text-gray-500"
              >
                <th role="columnheader" scope="col" className="px-3 py-2 font-medium">
                  Name
                </th>
                <th role="columnheader" scope="col" className="px-3 py-2 font-medium">
                  Email
                </th>
                <th role="columnheader" scope="col" className="px-3 py-2 font-medium">
                  Role
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((user, index) => {
                const rowProps = getItemProps(index);
                const selected = selectedIndex === index;

                return (
                  <tr
                    key={user.id}
                    role="row"
                    aria-selected={selected}
                    aria-label={`${user.name}, ${user.role}`}
                    className={cn(
                      "cursor-pointer border-b border-gray-100 hover:bg-gray-50",
                      "focus:bg-brand-50 focus:outline focus:outline-2 focus:-outline-offset-2 focus:outline-brand-600",
                      selected && "bg-brand-50"
                    )}
                    onClick={() => openProfile(user)}
                    {...rowProps}
                    onFocus={(event) => {
                      rowProps.onFocus(event);
                      setSelectedIndex(index);
                    }}
                  >
                    <td role="gridcell" className="px-3 py-2 font-medium text-gray-900">
                      {user.name}
                    </td>
                    <td role="gridcell" className="px-3 py-2 text-gray-600">
                      {user.email}
                    </td>
                    <td role="gridcell" className="px-3 py-2">
                      <Badge variant="neutral">{user.role}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
