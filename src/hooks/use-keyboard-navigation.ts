"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

/**
 * Roving-tabindex keyboard navigation for a vertical list of items
 * (table rows, listbox options, menu items).
 *
 * The list exposes a single tab stop: one item has tabIndex=0 and all
 * others have tabIndex=-1, so Tab enters/leaves the list in one press.
 * Arrow Up/Down (plus Home/End) move DOM focus and selection between
 * items, Enter activates the focused item, and Escape clears the
 * selection without moving focus off the list.
 *
 * Reusable across list views: spread `getItemProps(index)` onto each
 * item element and keep rendering and click handling in the consumer.
 */

export interface KeyboardListNavigationOptions {
  /** Number of navigable items currently rendered. */
  itemCount: number;
  /** Called when Enter is pressed on (or the consumer activates) an item. */
  onActivate?: (index: number) => void;
  /** Called after Escape clears the selection. */
  onEscape?: () => void;
}

export interface KeyboardListItemProps {
  ref: (el: HTMLElement | null) => void;
  tabIndex: number;
  "aria-selected": boolean;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onFocus: () => void;
}

export interface KeyboardListNavigation {
  /** Index holding the single tab stop (tabIndex=0). */
  focusedIndex: number;
  /** Index exposed as aria-selected, or null when nothing is selected. */
  selectedIndex: number | null;
  /** Props to spread onto the element for the item at `index`. */
  getItemProps: (index: number) => KeyboardListItemProps;
  /** Programmatically select an item (e.g. on click/tap). */
  select: (index: number) => void;
  /** Clear the selection without moving focus. */
  clearSelection: () => void;
}

export function useKeyboardListNavigation({
  itemCount,
  onActivate,
  onEscape,
}: KeyboardListNavigationOptions): KeyboardListNavigation {
  // The roving tab stop stays put when selection is cleared so tabbing
  // back into the list resumes where the user left off.
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);

  // Keep indexes valid when items are removed or a shorter list renders.
  useEffect(() => {
    if (itemCount === 0) {
      setFocusedIndex(0);
      setSelectedIndex(null);
    } else if (focusedIndex > itemCount - 1) {
      setFocusedIndex(itemCount - 1);
      setSelectedIndex((current) =>
        current !== null && current > itemCount - 1 ? itemCount - 1 : current
      );
    }
  }, [itemCount, focusedIndex]);

  const moveFocus = useCallback(
    (index: number) => {
      if (itemCount === 0) return;
      const next = Math.min(Math.max(index, 0), itemCount - 1);
      setFocusedIndex(next);
      setSelectedIndex(next);
      itemRefs.current[next]?.focus();
    },
    [itemCount]
  );

  const select = useCallback(
    (index: number) => {
      if (index < 0 || index > itemCount - 1) return;
      setFocusedIndex(index);
      setSelectedIndex(index);
    },
    [itemCount]
  );

  const clearSelection = useCallback(() => {
    setSelectedIndex(null);
    onEscape?.();
  }, [onEscape]);

  const getItemProps = useCallback(
    (index: number): KeyboardListItemProps => ({
      ref: (el: HTMLElement | null) => {
        itemRefs.current[index] = el;
      },
      tabIndex: index === focusedIndex ? 0 : -1,
      "aria-selected": selectedIndex === index,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        switch (event.key) {
          case "ArrowDown":
            event.preventDefault();
            moveFocus(index + 1);
            break;
          case "ArrowUp":
            event.preventDefault();
            moveFocus(index - 1);
            break;
          case "Home":
            event.preventDefault();
            moveFocus(0);
            break;
          case "End":
            event.preventDefault();
            moveFocus(itemCount - 1);
            break;
          case "Enter":
            event.preventDefault();
            onActivate?.(index);
            break;
          case "Escape":
            event.preventDefault();
            clearSelection();
            break;
        }
      },
      // Tabbing in or clicking focuses the item; mirror that in the
      // selection state so assistive tech announces the current row.
      onFocus: () => {
        setFocusedIndex(index);
        setSelectedIndex(index);
      },
    }),
    [focusedIndex, selectedIndex, itemCount, moveFocus, onActivate, clearSelection]
  );

  return { focusedIndex, selectedIndex, getItemProps, select, clearSelection };
}
