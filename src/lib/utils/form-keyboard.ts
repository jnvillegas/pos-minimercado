import type React from "react";

const FOCUSABLE_SELECTOR = [
  'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  'button[type="submit"]:not([disabled]):not([tabindex="-1"])',
].join(", ");

const IGNORED_INPUT_TYPES = new Set(["button", "submit", "reset", "file"]);

/**
 * Advances focus to the next visible enabled field (or submit button) when
 * pressing Enter inside a form, instead of submitting immediately.
 * Pressing Enter once the submit button is focused submits the form naturally.
 */
export function handleFormEnterNavigation(
  e: React.KeyboardEvent<HTMLFormElement>
): void {
  if (
    e.key !== "Enter" ||
    e.nativeEvent.isComposing ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  ) {
    return;
  }

  const target = e.target as HTMLElement | null;
  if (!target || target.dataset.enterIgnore === "true") {
    return;
  }

  const tagName = target.tagName;
  if (tagName === "BUTTON" || tagName === "A") {
    return;
  }

  if (tagName === "TEXTAREA" && e.shiftKey) {
    return;
  }

  if (tagName !== "INPUT" && tagName !== "SELECT" && tagName !== "TEXTAREA") {
    return;
  }

  if (tagName === "INPUT") {
    const inputType = (target as HTMLInputElement).type.toLowerCase();
    if (IGNORED_INPUT_TYPES.has(inputType)) {
      return;
    }
  }

  const focusables = Array.from(
    e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter((el) => el.offsetParent !== null);

  const currentIndex = focusables.indexOf(target);
  if (currentIndex !== -1 && currentIndex + 1 < focusables.length) {
    e.preventDefault();
    focusables[currentIndex + 1].focus();
  }
}
