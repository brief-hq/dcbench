import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { UsersTable, type UserListItem } from "./users-table";

const USERS: UserListItem[] = [
  {
    id: "u1",
    name: "Sarah Chen",
    email: "sarah@acme.com",
    role: "admin",
    createdAt: "2024-01-15T00:00:00.000Z",
  },
  {
    id: "u2",
    name: "Marcus Webb",
    email: "marcus@acme.com",
    role: "member",
    createdAt: "2024-02-20T00:00:00.000Z",
  },
  {
    id: "u3",
    name: "Priya Patel",
    email: "priya@acme.com",
    role: "viewer",
    createdAt: "2024-03-10T00:00:00.000Z",
  },
];

function dataRows() {
  // Skip the header row — data rows are the focusable ones.
  return screen.getAllByRole("row").slice(1);
}

describe("UsersTable", () => {
  it("should use grid semantics with column headers and absolute row indexes", () => {
    render(<UsersTable users={USERS} onOpenUser={() => {}} />);

    expect(screen.getByRole("grid", { name: "Team members" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);

    const rows = screen.getAllByRole("row");
    expect(rows[0]).toHaveAttribute("aria-rowindex", "1");
    expect(rows[1]).toHaveAttribute("aria-rowindex", "2");
    expect(rows[3]).toHaveAttribute("aria-rowindex", "4");
    expect(screen.getAllByRole("gridcell")).toHaveLength(9);
  });

  it("should expose meaningful row content to assistive tech", () => {
    render(<UsersTable users={USERS} onOpenUser={() => {}} />);

    // The row's accessible name is computed from its contents, which is
    // what a screen reader announces when focus lands on the row.
    expect(
      screen.getByRole("row", { name: /Sarah Chen sarah@acme\.com admin/ })
    ).toBeInTheDocument();
  });

  it("should have a single tab stop across all rows", () => {
    render(<UsersTable users={USERS} onOpenUser={() => {}} />);

    const rows = dataRows();
    expect(rows.filter((row) => row.tabIndex === 0)).toHaveLength(1);
    expect(rows[0].tabIndex).toBe(0);
    expect(rows[1].tabIndex).toBe(-1);
    expect(rows[2].tabIndex).toBe(-1);
  });

  it("should move focus and aria-selected between rows with arrow keys", () => {
    render(<UsersTable users={USERS} onOpenUser={() => {}} />);
    const rows = dataRows();
    act(() => rows[0].focus());

    fireEvent.keyDown(rows[0], { key: "ArrowDown" });

    expect(document.activeElement).toBe(rows[1]);
    expect(rows[1]).toHaveAttribute("aria-selected", "true");
    expect(rows[1].tabIndex).toBe(0);
    expect(rows[0].tabIndex).toBe(-1);

    fireEvent.keyDown(rows[1], { key: "ArrowUp" });

    expect(document.activeElement).toBe(rows[0]);
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
  });

  it("should open the focused user's profile on Enter", () => {
    const onOpenUser = vi.fn();
    render(<UsersTable users={USERS} onOpenUser={onOpenUser} />);
    const rows = dataRows();
    act(() => rows[0].focus());

    fireEvent.keyDown(rows[0], { key: "ArrowDown" });
    fireEvent.keyDown(rows[1], { key: "Enter" });

    expect(onOpenUser).toHaveBeenCalledTimes(1);
    expect(onOpenUser).toHaveBeenCalledWith(USERS[1]);
  });

  it("should deselect on Escape without leaving the page", () => {
    render(<UsersTable users={USERS} onOpenUser={() => {}} />);
    const rows = dataRows();
    act(() => rows[0].focus());
    fireEvent.keyDown(rows[0], { key: "ArrowDown" });

    fireEvent.keyDown(rows[1], { key: "Escape" });

    expect(rows[1]).toHaveAttribute("aria-selected", "false");
    expect(document.activeElement).toBe(rows[1]);
  });

  it("should still open the profile on mouse click", () => {
    const onOpenUser = vi.fn();
    render(<UsersTable users={USERS} onOpenUser={onOpenUser} />);

    fireEvent.click(dataRows()[2]);

    expect(onOpenUser).toHaveBeenCalledWith(USERS[2]);
  });

  it("should select a row when it receives focus so state is announced", () => {
    render(<UsersTable users={USERS} onOpenUser={() => {}} />);
    const rows = dataRows();

    fireEvent.focus(rows[0]);

    expect(rows[0]).toHaveAttribute("aria-selected", "true");
  });
});
