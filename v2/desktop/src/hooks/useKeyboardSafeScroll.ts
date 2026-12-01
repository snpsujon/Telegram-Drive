import { useCallback } from "react";
import { isMobileUi } from "../lib/platform";

/** Scroll focused inputs into view when the on-screen keyboard opens (Android). */
export function useKeyboardSafeScroll() {
  const onFocusCapture = useCallback((e: React.FocusEvent) => {
    if (!isMobileUi()) return;
    const target = e.target;
    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLSelectElement)
    ) {
      return;
    }
    window.setTimeout(() => {
      target.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 320);
  }, []);

  return { onFocusCapture };
}
