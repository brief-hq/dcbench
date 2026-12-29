import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { UsersTable } from "./users-table";
import { toast } from "sonner";
import type { User } from "@/types/user";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const USERS: User[] = [
  {
    id: "u1",
    email: "ada@example.com",
    name: "Ada Lovelace",
    role: "admin",
    teamId: "t1",
    avatarUrl: null,
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2024-01-01T00:00:00.000Z",
  },
  {
    id: "u2",
    email: "grace@example.com",
    name: "Grace Hopper",
    role: "member",
    teamId: "t1",
    avatarUrl: null,
    createdAt: "2024-01-02T00:00:00.000Z",
    updatedAt: "2024-01-02T00:00:00.000Z",
  },
  {
    id: "u3",
    email: "alan@example.com",
    name: "Alan Turing",
    role: "viewer",
    teamId: "t1",
    avatarUrl: null,
    createdAt: "2024-01-03T00:00:00.000Z",
    updatedAt: "2024-01-03T00:00:00.000Z",
  },
];

function stubFetch(response: Partial<Response> & { json: () => Promise<unknown> }) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, ...response }));
}

async function renderTable() {
  render(<UsersTable />);
  const grid = await screen.findByRole("grid");
  // Skip the column-header row; data rows carry the accessible name.
  const rows = within(grid).getAllByRole("row").slice(1);
  return { grid, rows };
}

describe("UsersTable", () => {
  beforeEach(() => {
    stubFetch({ json: () => Promise.resolve({ data: USERS }) });
    window.location.hash = "";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  describe("single Tab stop (roving tabindex)", () => {
    it("exposes exactly one tabbable row so Tab enters and exits the table once", async () => {
      const { grid, rows } = await renderTable();

      expect(rows).toHaveLength(3);
      expect(rows[0]).toHaveAttribute("tabindex", "0");
      rows.slice(1).forEach((row) => {
        expect(row).toHaveAttribute("tabindex", "-1");
      });

      // No other focusable elements inside the grid to add Tab stops.
      const tabbables = grid.querySelectorAll('[tabindex="0"]');
      expect(tabbables).toHaveLength(1);
    });

    it("keeps the roving position so Tab re-enters at the last focused row", async () => {
      const { rows } = await renderTable();

      rows[0].focus();
      fireEvent.keyDown(rows[0], { key: "ArrowDown" });

      expect(rows[1]).toHaveAttribute("tabindex", "0");
      expect(rows[0]).toHaveAttribute("tabindex", "-1");
    });
  });

  describe("arrow key navigation", () => {
    it("moves focus to the next row on ArrowDown and back on ArrowUp", async () => {
      const { rows } = await renderTable();

      rows[0].focus();
      fireEvent.keyDown(rows[0], { key: "ArrowDown" });
      expect(rows[1]).toHaveFocus();

      fireEvent.keyDown(rows[1], { key: "ArrowUp" });
      expect(rows[0]).toHaveFocus();
    });

    it("does not wrap past the first or last row", async () => {
      const { rows } = await renderTable();

      rows[0].focus();
      fireEvent.keyDown(rows[0], { key: "ArrowUp" });
      expect(rows[0]).toHaveFocus();

      rows[2].focus();
      fireEvent.keyDown(rows[2], { key: "ArrowDown" });
      expect(rows[2]).toHaveFocus();
    });

    it("jumps to the first row on Home and the last row on End", async () => {
      const { rows } = await renderTable();

      rows[1].focus();
      fireEvent.keyDown(rows[1], { key: "End" });
      expect(rows[2]).toHaveFocus();

      fireEvent.keyDown(rows[2], { key: "Home" });
      expect(rows[0]).toHaveFocus();
    });
  });

  describe("Enter and mouse activation", () => {
    it("navigates to the focused user's profile on Enter", async () => {
      const { rows } = await renderTable();

      rows[1].focus();
      fireEvent.keyDown(rows[1], { key: "Enter" });

      expect(window.location.hash).toBe("#u2");
    });

    it("still navigates on row click (mouse behavior preserved)", async () => {
      const { rows } = await renderTable();

      fireEvent.click(rows[2]);

      expect(window.location.hash).toBe("#u3");
    });
  });

  describe("Escape to deselect", () => {
    it("clears row focus and selection without navigating away", async () => {
      const { rows } = await renderTable();

      act(() => rows[1].focus());
      expect(rows[1]).toHaveAttribute("aria-selected", "true");

      fireEvent.keyDown(rows[1], { key: "Escape" });

      expect(rows[1]).not.toHaveFocus();
      rows.forEach((row) => {
        expect(row).toHaveAttribute("aria-selected", "false");
      });
      expect(window.location.hash).toBe("");
    });
  });

  describe("screen reader semantics", () => {
    it("uses grid/row/columnheader/gridcell roles", async () => {
      const { grid, rows } = await renderTable();

      expect(grid).toHaveAccessibleName("Team Members");
      expect(within(grid).getAllByRole("columnheader")).toHaveLength(3);
      expect(within(rows[0]).getAllByRole("gridcell")).toHaveLength(3);
    });

    it("gives each row an accessible name with the user's name and role", async () => {
      const { rows } = await renderTable();

      expect(rows[0]).toHaveAccessibleName("Ada Lovelace, admin");
      expect(rows[1]).toHaveAccessibleName("Grace Hopper, member");
      expect(rows[2]).toHaveAccessibleName("Alan Turing, viewer");
    });
  });

  describe("load failure", () => {
    it("shows a sonner error toast with a help-center link when the fetch fails", async () => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));

      render(<UsersTable />);

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith(
          expect.stringContaining("https://help.example.com/errors")
        );
      });
    });
  });
});
