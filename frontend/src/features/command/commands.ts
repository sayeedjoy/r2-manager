import { useEffect, useSyncExternalStore } from "react";
import type { LucideIcon } from "lucide-react";

/** The modifier key's label on this platform, for shortcut hints. */
export const MOD_KEY = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl";

/** One entry in the ⌘K palette. */
export interface PaletteCommand {
  id: string;
  /** Heading the entry is listed under, e.g. "This folder". */
  group: string;
  label: string;
  icon?: LucideIcon;
  /** Extra words the search should match. */
  keywords?: string[];
  /** Shown on the right, e.g. "/" for the filter. */
  shortcut?: string;
  run: () => void;
}

// Pages contribute commands for what they show (the browser: upload, new folder, subfolders) while mounted.
// A plain external store: the palette is the only reader, and it only subscribes while open.
const sources = new Map<string, PaletteCommand[]>();
const listeners = new Set<() => void>();
let snapshot: PaletteCommand[] = [];

function emit() {
  snapshot = [...sources.values()].flat();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Adds `commands` to the palette while the calling component is mounted. Pass a memoized array. */
export function useRegisterCommands(source: string, commands: PaletteCommand[]) {
  useEffect(() => {
    sources.set(source, commands);
    emit();
    return () => {
      sources.delete(source);
      emit();
    };
  }, [source, commands]);
}

/** Every command pages have registered, in registration order. */
export function useRegisteredCommands(): PaletteCommand[] {
  return useSyncExternalStore(subscribe, () => snapshot);
}

// Open state lives here too, so a page (or the header button) can open the palette without prop drilling.
let open = false;
const openListeners = new Set<() => void>();

export function setPaletteOpen(next: boolean) {
  if (open === next) return;
  open = next;
  openListeners.forEach((l) => l());
}

export function togglePalette() {
  setPaletteOpen(!open);
}

export function usePaletteOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      openListeners.add(l);
      return () => openListeners.delete(l);
    },
    () => open,
  );
}
