"use client";

import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useKeyboardListNavigation } from "@/hooks/use-keyboard-navigation";
import type { User } from "@/types/user";

export type UserListItem = Pick<
  User,
  "id" | "name" | "email" | "role" | "createdAt"
>;

interface UsersTableProps {
  users: UserListItem[];
  /** Open the user's profile — fired by both row click/tap and Enter. */
  onOpenUser: (user: UserListItem) => void;
}

const roleVariant = {
  admin: "default" as const,
  member: "neutral" as const,
  viewer: "warning" as const,
};

/**
 * Users list as an ARIA grid with row-level keyboard navigation.
 *
 * Rows are the operable unit: a roving tabindex gives the table a single
 * tab stop, Arrow Up/Down move between rows, Enter opens the focused
 * user's profile, and Escape deselects. Cells are not independently
 * focusable, so Left/Right cell navigation does not apply. aria-rowindex
 * is absolute (header row = 1) and aria-rowcount is -1 because the list
 * is cursor-paginated and the total is unknown.
 */
export function UsersTable({ users, onOpenUser }: UsersTableProps) {
  const { getItemProps, select } = useKeyboardListNavigation({
    itemCount: users.length,
    onActivate: (index) => onOpenUser(users[index]),
  });

  return (
    <table
      role="grid"
      aria-label="Team members"
      aria-rowcount={-1}
      className="w-full border-collapse text-left"
    >
      <thead>
        <tr role="row" aria-rowindex={1} className="border-b border-gray-200">
          <th role="columnheader" className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-gray-500">
            Name
          </th>
          <th role="columnheader" className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-gray-500">
            Role
          </th>
          <th role="columnheader" className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-gray-500">
            Joined
          </th>
        </tr>
      </thead>
      <tbody>
        {users.map((user, index) => {
          const itemProps = getItemProps(index);
          return (
            <tr
              key={user.id}
              role="row"
              aria-rowindex={index + 2}
              {...itemProps}
              onClick={() => {
                select(index);
                onOpenUser(user);
              }}
              className={cn(
                "cursor-pointer border-b border-gray-100 transition-colors",
                "hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500",
                itemProps["aria-selected"] && "bg-brand-50"
              )}
            >
              <td role="gridcell" className="px-4 py-3">
                <p className="text-sm font-medium text-gray-900">{user.name}</p>
                <p className="text-xs text-gray-500">{user.email}</p>
              </td>
              <td role="gridcell" className="px-4 py-3">
                <Badge variant={roleVariant[user.role]}>{user.role}</Badge>
              </td>
              <td role="gridcell" className="px-4 py-3 text-sm text-gray-600">
                {format(new Date(user.createdAt), "MMM d, yyyy")}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
