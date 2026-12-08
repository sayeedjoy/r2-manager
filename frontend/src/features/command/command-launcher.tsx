import { lazy, Suspense, useEffect, useState } from "react"
import { Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import {
  MOD_KEY,
  setPaletteOpen,
  togglePalette,
  usePaletteOpen,
} from "./commands"

// R1.1: cmdk and the palette load the first time it opens (or the button is hovered), not with the page.
const loadPalette = () => import("./command-palette")
const CommandPalette = lazy(loadPalette)

/** Ctrl/⌘+K opens the palette from anywhere in the app, text fields included, the way most apps do it. */
export function CommandLauncher() {
  const open = usePaletteOpen()
  const [mounted, setMounted] = useState(false)
  if (open && !mounted) setMounted(true)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key.toLowerCase() !== "k" ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey
      )
        return
      event.preventDefault()
      togglePalette()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  // Kept mounted after the first open, so closing plays the dialog's exit and reopening is instant.
  return mounted ? (
    <Suspense fallback={null}>
      <CommandPalette open={open} />
    </Suspense>
  ) : null
}

/** The header's search field look-alike: opens the palette, and warms its code on hover or focus. */
export function CommandButton() {
  return (
    <Button
      variant="outline"
      size="sm"
      // A centred square on phones (40px where touch makes every control 40px tall), the full search field from sm up.
      className="w-8 justify-center gap-2 px-0! font-normal text-muted-foreground sm:w-56 sm:justify-start sm:px-3! pointer-coarse:w-10 pointer-coarse:sm:w-56"
      onClick={() => setPaletteOpen(true)}
      onPointerEnter={() => void loadPalette()}
      onFocus={() => void loadPalette()}
      aria-label="Open command palette"
      aria-keyshortcuts="Control+K Meta+K"
    >
      <Search data-icon="inline-start" />
      <span className="hidden flex-1 text-left sm:inline">
        Search or jump to…
      </span>
      <KbdGroup className="hidden sm:inline-flex">
        <Kbd>{MOD_KEY}</Kbd>
        <Kbd>K</Kbd>
      </KbdGroup>
    </Button>
  )
}
