import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import type { KeyboardEvent } from "react";
import { useRovingTabIndex } from "./use-roving-tab-index";

function keyEvent(key: string): KeyboardEvent<HTMLButtonElement> {
  return { key, preventDefault: vi.fn() } as unknown as KeyboardEvent<HTMLButtonElement>;
}

function attachItems(
  getItemProps: (index: number) => { ref: (el: HTMLButtonElement | null) => void },
  count: number
) {
  return Array.from({ length: count }, (_, i) => {
    const el = document.body.appendChild(document.createElement("button"));
    getItemProps(i).ref(el);
    return el;
  });
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("useRovingTabIndex", () => {
  it("makes only the active item tabbable", () => {
    const { result } = renderHook(() => useRovingTabIndex({ itemCount: 3 }));

    expect(result.current.getItemProps(0).tabIndex).toBe(0);
    expect(result.current.getItemProps(1).tabIndex).toBe(-1);
    expect(result.current.getItemProps(2).tabIndex).toBe(-1);
  });

  it("moves DOM focus on ArrowDown/ArrowUp and clamps at the ends", () => {
    const { result } = renderHook(() =>
      useRovingTabIndex<HTMLButtonElement>({ itemCount: 2 })
    );
    const items = attachItems(result.current.getItemProps, 2);

    act(() => result.current.getItemProps(0).onKeyDown(keyEvent("ArrowDown")));
    expect(items[1]).toHaveFocus();
    expect(result.current.focusedIndex).toBe(1);

    // Clamped: ArrowDown on the last item is a no-op.
    act(() => result.current.getItemProps(1).onKeyDown(keyEvent("ArrowDown")));
    expect(result.current.focusedIndex).toBe(1);

    act(() => result.current.getItemProps(1).onKeyDown(keyEvent("ArrowUp")));
    expect(items[0]).toHaveFocus();

    // Clamped: ArrowUp on the first item is a no-op.
    act(() => result.current.getItemProps(0).onKeyDown(keyEvent("ArrowUp")));
    expect(result.current.focusedIndex).toBe(0);
  });

  it("invokes onActivate for Enter and onDismiss (after blur) for Escape", () => {
    const onActivate = vi.fn();
    const onDismiss = vi.fn();
    const { result } = renderHook(() =>
      useRovingTabIndex<HTMLButtonElement>({ itemCount: 2, onActivate, onDismiss })
    );
    const items = attachItems(result.current.getItemProps, 2);

    act(() => result.current.getItemProps(1).onKeyDown(keyEvent("Enter")));
    expect(onActivate).toHaveBeenCalledWith(1);

    items[1].focus();
    act(() => result.current.getItemProps(1).onKeyDown(keyEvent("Escape")));
    expect(onDismiss).toHaveBeenCalledWith(1);
    expect(items[1]).not.toHaveFocus();
  });

  it("clamps the roving position when the item list shrinks", () => {
    const { result, rerender } = renderHook(
      ({ itemCount }) => useRovingTabIndex({ itemCount }),
      { initialProps: { itemCount: 3 } }
    );
    const props = result.current.getItemProps(2);
    act(() => props.onFocus({} as never));
    expect(result.current.focusedIndex).toBe(2);

    rerender({ itemCount: 2 });
    expect(result.current.focusedIndex).toBe(1);
  });
});
