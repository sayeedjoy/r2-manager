"use client";
// beui.dev/components/motion/theme-toggle
// Adapted: themes come from the app's ThemeProvider (not next-themes) and the
// reveal lives in lib/theme-transition so the provider can run it on every change.

import { Moon, Sun } from "lucide-react";
import { type ComponentPropsWithoutRef, useEffect, useState } from "react";
import { ActionSwapIcon } from "@/components/motion/action-swap";
import { useTheme } from "@/components/theme-provider";
import { useMessages } from "@/lib/i18n";
import type { RectStart, ThemeVariant } from "@/lib/theme-transition";
import { cn } from "@/lib/utils";

export type { RectStart, ThemeVariant } from "@/lib/theme-transition";

/** English defaults. Override per instance with `labels`, or app-wide with `LocaleProvider`. */
export const themeToggleMessages = {
  switchToLight: "Switch to light mode",
  switchToDark: "Switch to dark mode",
};

export type ThemeToggleMessages = typeof themeToggleMessages;

export interface ThemeToggleProps
  extends Omit<ComponentPropsWithoutRef<"button">, "children" | "onClick"> {
  /** Animation variant. Default: "rectangle". */
  variant?: ThemeVariant;
  /** Origin direction for the reveal. Default: "bottom-up". */
  start?: RectStart;
  /** Classes merged onto the sun and moon icons. */
  iconClassName?: string;
  /** Override any built-in string. */
  labels?: Partial<ThemeToggleMessages>;
}

export function useThemeToggle({
  variant = "rectangle",
  start = "bottom-up",
}: {
  /** Shape of the view transition reveal. Default: "rectangle" */
  variant?: ThemeVariant;
  /** Where the reveal starts. Ignored by "blinds". Default: "bottom-up" */
  start?: RectStart;
} = {}) {
  // The app's ThemeProvider already plays the reveal on every change.
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const resolvedTheme =
    theme === "system"
      ? mounted && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme;
  const isDark = mounted && resolvedTheme === "dark";

  const toggle = () => setTheme(isDark ? "light" : "dark", { variant, start });

  return { isDark, mounted, toggle };
}

export function ThemeToggle({
  variant = "rectangle",
  start = "bottom-up",
  className,
  iconClassName,
  labels,
  ...rest
}: ThemeToggleProps) {
  const t = useMessages("themeToggle", themeToggleMessages, labels);
  const { isDark, mounted, toggle } = useThemeToggle({ variant, start });

  return (
    <button
      type="button"
      aria-label={t(mounted && isDark ? "switchToLight" : "switchToDark")}
      onClick={toggle}
      className={cn("flex items-center justify-center", className)}
      {...rest}
    >
      {mounted ? (
        <ActionSwapIcon
          value={isDark ? "dark" : "light"}
          animation="blur"
          className={iconClassName}
        >
          {isDark ? (
            <Sun className={iconClassName} />
          ) : (
            <Moon className={iconClassName} />
          )}
        </ActionSwapIcon>
      ) : (
        <span className={iconClassName} aria-hidden="true" />
      )}
    </button>
  );
}
