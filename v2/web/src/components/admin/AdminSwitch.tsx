"use client";

import { useId, type ReactNode } from "react";

export function AdminSwitch({
  checked,
  onCheckedChange,
  disabled = false,
  label = "Active",
  id,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: ReactNode;
  id?: string;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <label
      htmlFor={inputId}
      className={`admin-switch text-sm ${disabled ? "admin-switch--disabled" : ""}`}
    >
      <input
        id={inputId}
        type="checkbox"
        role="switch"
        className="admin-switch-input"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onCheckedChange(e.target.checked)}
      />
      <span className="admin-switch-track" aria-hidden="true">
        <span className="admin-switch-thumb" />
      </span>
      {label != null && label !== "" ? (
        <span className="font-medium text-[var(--muted)]">{label}</span>
      ) : null}
    </label>
  );
}
