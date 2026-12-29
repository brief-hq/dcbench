import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { useKeyboardListNavigation } from "./use-keyboard-navigation";

function TestList({
  items,
  onActivate,
  onEscape,
}: {
  items: string[];
  onActivate?: (index: number) => void;
  onEscape?: () => void;
}) {
  const { getItemProps } = useKeyboardListNavigation({
    itemCount: items.length,
    onActivate,
    onEscape,
  });

  return (
    <ul role="listbox" aria-label="Test list">
      {items.map((item, index) => (
        // eslint-disable-next-line jsx-a11y/role-has-required-aria-props -- aria-selected comes from getItemProps
        <li key={item} role="option" {...getItemProps(index)}>
          {item}
        </li>
      ))}
    </ul>
  );
}

const ITEMS = ["Alpha", "Beta", "Gamma"];

describe("useKeyboardListNavigation", () => {
  it("should expose a single tab stop (roving tabindex)", () => {
    render(<TestList items={ITEMS} />);
    const options = screen.getAllByRole("option");
    expect(options.filter((el) => el.tabIndex === 0)).toHaveLength(1);
    expect(options[0].tabIndex).toBe(0);
    expect(options[1].tabIndex).toBe(-1);
  });

  it("should move focus and selection down with ArrowDown", () => {
    render(<TestList items={ITEMS} />);
    const options = screen.getAllByRole("option");
    act(() => options[0].focus());

    fireEvent.keyDown(options[0], { key: "ArrowDown" });

    expect(document.activeElement).toBe(options[1]);
    expect(options[1].tabIndex).toBe(0);
    expect(options[0].tabIndex).toBe(-1);
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(options[0]).toHaveAttribute("aria-selected", "false");
  });

  it("should move focus up with ArrowUp and not go past the first item", () => {
    render(<TestList items={ITEMS} />);
    const options = screen.getAllByRole("option");
    act(() => options[0].focus());

    fireEvent.keyDown(options[0], { key: "ArrowDown" });
    fireEvent.keyDown(options[1], { key: "ArrowUp" });
    expect(document.activeElement).toBe(options[0]);

    fireEvent.keyDown(options[0], { key: "ArrowUp" });
    expect(document.activeElement).toBe(options[0]);
  });

  it("should not move past the last item with ArrowDown", () => {
    render(<TestList items={ITEMS} />);
    const options = screen.getAllByRole("option");
    act(() => options[0].focus());

    fireEvent.keyDown(options[0], { key: "End" });
    expect(document.activeElement).toBe(options[2]);

    fireEvent.keyDown(options[2], { key: "ArrowDown" });
    expect(document.activeElement).toBe(options[2]);
  });

  it("should jump to first and last items with Home and End", () => {
    render(<TestList items={ITEMS} />);
    const options = screen.getAllByRole("option");
    act(() => options[0].focus());

    fireEvent.keyDown(options[0], { key: "End" });
    expect(document.activeElement).toBe(options[2]);

    fireEvent.keyDown(options[2], { key: "Home" });
    expect(document.activeElement).toBe(options[0]);
  });

  it("should call onActivate with the item index on Enter", () => {
    const onActivate = vi.fn();
    render(<TestList items={ITEMS} onActivate={onActivate} />);
    const options = screen.getAllByRole("option");
    act(() => options[0].focus());

    fireEvent.keyDown(options[0], { key: "ArrowDown" });
    fireEvent.keyDown(options[1], { key: "Enter" });

    expect(onActivate).toHaveBeenCalledWith(1);
  });

  it("should clear selection on Escape without moving focus", () => {
    const onEscape = vi.fn();
    render(<TestList items={ITEMS} onEscape={onEscape} />);
    const options = screen.getAllByRole("option");
    act(() => options[0].focus());

    fireEvent.keyDown(options[0], { key: "ArrowDown" });
    expect(options[1]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(options[1], { key: "Escape" });

    expect(options[1]).toHaveAttribute("aria-selected", "false");
    expect(document.activeElement).toBe(options[1]);
    expect(onEscape).toHaveBeenCalled();
  });

  it("should select an item when it receives focus (Tab into list)", () => {
    render(<TestList items={ITEMS} />);
    const options = screen.getAllByRole("option");

    fireEvent.focus(options[0]);

    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[0].tabIndex).toBe(0);
  });

  it("should keep indexes in bounds when the list shrinks", () => {
    const { rerender } = render(<TestList items={ITEMS} />);
    const options = screen.getAllByRole("option");
    act(() => options[0].focus());
    fireEvent.keyDown(options[0], { key: "End" });

    rerender(<TestList items={ITEMS.slice(0, 1)} />);

    const remaining = screen.getAllByRole("option");
    expect(remaining).toHaveLength(1);
    expect(remaining[0].tabIndex).toBe(0);
  });
});
