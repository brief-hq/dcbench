"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent } from "react";

export interface UseRovingTabIndexOptions {
  /** Number of focusable items in the composite widget. */
  itemCount: number;
  /** Called when the user activates the focused item with Enter. */
  onActivate?: (index: number) => void;
  /** Called when the user presses Escape on an item; the item is blurred first. */
  onDismiss?: (index: number) => void;
}

export interface RovingItemProps<T extends HTMLElement> {
  ref: (element: T | null) => void;
  tabIndex: number;
  onFocus: (event: FocusEvent<T>) => void;
  onKeyDown: (event: KeyboardEvent<T>) => void;
}

/**
 * Roving tabindex for composite widgets (grids, listboxes, menus) per the
 * WAI-ARIA Authoring Practices.
 *
 * The widget becomes a single Tab stop: only the active item has
 * `tabIndex={0}`, every other item has `tabIndex={-1}`. Arrow keys move
 * focus between items without wrapping at the ends, Home/End jump to the
 * first/last item, Enter activates, and Escape dismisses.
 *
 * Spread the result of `getItemProps(index)` onto each item element.
 */
export function useRovingTabIndex<T extends HTMLElement>({
  itemCount,
  onActivate,
  onDismiss,
}: UseRovingTabIndexOptions) {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const itemRefs = useRef<(T | null)[]>([]);

  // Keep the roving position valid when the item list shrinks.
  useEffect(() => {
    if (itemCount > 0 && focusedIndex >= itemCount) {
      setFocusedIndex(itemCount - 1);
    }
  }, [itemCount, focusedIndex]);

  const moveFocus = useCallback(
    (index: number) => {
      // Clamp instead of wrapping: Arrow Up on the first item and
      // Arrow Down on the last item are no-ops.
      if (index < 0 || index >= itemCount) return;
      setFocusedIndex(index);
      itemRefs.current[index]?.focus();
    },
    [itemCount]
  );

  const getItemProps = useCallback(
    (index: number): RovingItemProps<T> => ({
      ref: (element) => {
        itemRefs.current[index] = element;
      },
      tabIndex: index === focusedIndex ? 0 : -1,
      onFocus: () => setFocusedIndex(index),
      onKeyDown: (event) => {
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
            itemRefs.current[index]?.blur();
            onDismiss?.(index);
            break;
        }
      },
    }),
    [focusedIndex, itemCount, moveFocus, onActivate, onDismiss]
  );

  return { focusedIndex, getItemProps };
}
