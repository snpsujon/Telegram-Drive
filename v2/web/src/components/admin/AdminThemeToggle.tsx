"use client";

import { Moon, Sparkles, Sun } from "lucide-react";
import { ADMIN_THEME_MODES } from "@/lib/admin-theme";
import { useAdminTheme } from "./AdminThemeProvider";
import type { AdminThemeMode } from "@/lib/admin-theme";

const icons: Record<AdminThemeMode, typeof Moon> = {
  classic: Moon,
  light: Sun,
  futuristic: Sparkles,
};

export function AdminThemeToggle({ compact }: { compact?: boolean }) {
  const { theme, setTheme } = useAdminTheme();

  if (compact) {
    const modes = ADMIN_THEME_MODES;
    const idx = modes.findIndex((m) => m.id === theme);
    const next = modes[(idx + 1) % modes.length];
    const Icon = icons[theme];
    return (
      <button
        type="button"
        onClick={() => setTheme(next.id)}
        className="admin-theme-cycle rounded-lg border border-[var(--border)] p-2 text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
        title={`Theme: ${modes.find((m) => m.id === theme)?.label}. Click for ${next.label}`}
        aria-label="Cycle admin theme"
      >
        <Icon className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div
      className="admin-theme-toggle flex rounded-xl border border-[var(--border)] bg-[var(--card)] p-1"
      role="group"
      aria-label="Admin panel theme"
    >
      {ADMIN_THEME_MODES.map((mode) => {
        const Icon = icons[mode.id];
        const active = theme === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => setTheme(mode.id)}
            title={mode.description}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              active
                ? "bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
            aria-pressed={active}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
}
