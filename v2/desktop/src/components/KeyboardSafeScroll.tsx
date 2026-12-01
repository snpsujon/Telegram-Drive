import type { ReactNode } from "react";
import { useKeyboardSafeFocus } from "../hooks/useKeyboardSafeFocus";

type Props = {
  children: ReactNode;
  className?: string;
};

/** Scrollable region that keeps focused inputs visible above the mobile keyboard. */
export function KeyboardSafeScroll({ children, className = "" }: Props) {
  const { onFocusCapture } = useKeyboardSafeFocus();

  return (
    <div
      className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${className}`.trim()}
      onFocusCapture={onFocusCapture}
    >
      {children}
    </div>
  );
}
