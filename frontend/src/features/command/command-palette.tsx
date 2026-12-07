import { useEffect, useMemo, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { LayoutDashboard, Monitor, Moon, Sun, UserRound } from "lucide-react"
import { roleHasCapability, usesPasswordLogin } from "@r2-manager/shared"
import {
  CommandPalette as BeCommandPalette,
  type CommandItem,
} from "@/components/motion/command-palette"
import { useTheme } from "@/components/theme-provider"
import { BUCKET_ICON_COMPONENTS } from "@/features/buckets/bucket-appearance"
import { NAV_SECTIONS, bucketPath } from "@/components/layout/nav"
import { useBuckets } from "@/hooks/use-listing"
import { useMe } from "@/hooks/use-me"
import {
  setPaletteOpen,
  useRegisteredCommands,
  type PaletteCommand,
} from "./commands"

/**
 * NFR-05: the ⌘K palette. Jumps to buckets and admin pages, switches theme, and runs whatever the current
 * page registered (see commands.ts). Loaded on demand the first time it opens.
 */
export default function CommandPalette({ open }: { open: boolean }) {
  const navigate = useNavigate()
  const { data: buckets } = useBuckets()
  const { data: me } = useMe()
  const { setTheme } = useTheme()
  const pageCommands = useRegisteredCommands()
  // After a command runs, focus stays where it put it (the filter, a dialog) instead of going back to the trigger.
  const ranCommand = useRef(false)
  useEffect(() => {
    if (open) ranCommand.current = false
  }, [open])

  const commands = useMemo(() => {
    const go: PaletteCommand[] = [
      {
        id: "nav:/",
        group: "Go to",
        label: "Overview",
        icon: LayoutDashboard,
        keywords: ["home", "dashboard"],
        run: () => navigate("/"),
      },
    ]
    for (const bucket of buckets?.buckets ?? []) {
      go.push({
        id: `bucket:${bucket}`,
        group: "Buckets",
        label: bucket,
        icon: BUCKET_ICON_COMPONENTS[
          buckets?.appearance?.[bucket]?.icon ?? "database"
        ],
        keywords: ["bucket", "open"],
        run: () => navigate(bucketPath(bucket)),
      })
    }
    for (const section of NAV_SECTIONS) {
      if (!me || !roleHasCapability(me.role, section.capability)) continue
      for (const item of section.items) {
        if (item.passwordLoginOnly && !usesPasswordLogin(me.authMode)) continue
        go.push({
          id: `nav:${item.to}`,
          group: section.label,
          label: item.label,
          icon: item.icon,
          keywords: [section.label.toLowerCase()],
          run: () => navigate(item.to),
        })
      }
    }
    go.push({
      id: "nav:/account",
      group: "Account",
      label: "Account settings",
      icon: UserRound,
      keywords: ["profile", "password", "2fa"],
      run: () => navigate("/account"),
    })
    go.push(
      {
        id: "theme:light",
        group: "Theme",
        label: "Light theme",
        icon: Sun,
        keywords: ["appearance"],
        run: () => setTheme("light"),
      },
      {
        id: "theme:dark",
        group: "Theme",
        label: "Dark theme",
        icon: Moon,
        keywords: ["appearance"],
        shortcut: "D",
        run: () => setTheme("dark"),
      },
      {
        id: "theme:system",
        group: "Theme",
        label: "System theme",
        icon: Monitor,
        keywords: ["appearance", "auto"],
        run: () => setTheme("system"),
      }
    )
    // Page commands first: what you can do here is usually what you opened the palette for.
    return [...pageCommands, ...go]
  }, [buckets, me, navigate, setTheme, pageCommands])

  const items = useMemo<CommandItem[]>(
    () =>
      commands.map((c) => ({
        id: c.id,
        label: c.label,
        group: c.group,
        icon: c.icon,
        hint: c.shortcut,
        keywords: c.keywords,
        onSelect: () => {
          ranCommand.current = true
          c.run()
        },
      })),
    [commands]
  )

  return (
    <BeCommandPalette
      items={items}
      open={open}
      onOpenChange={setPaletteOpen}
      // CommandLauncher owns Ctrl/⌘+K, so the palette doesn't bind it a second time.
      shortcut={false}
      finalFocus={() => !ranCommand.current}
      emptyMessage="No results."
      labels={{
        dialog: "Command palette",
      }}
    />
  )
}
