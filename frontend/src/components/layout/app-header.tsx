import { useLocation, useMatch } from "react-router-dom"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/motion/breadcrumb"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { FileBreadcrumbs } from "@/features/files/breadcrumbs"
import { CommandButton } from "@/features/command/command-launcher"
import { MOD_KEY } from "@/features/command/commands"
import { NAV_SECTIONS } from "./nav"

/** The top bar of every page: where you are (plus the sidebar button on phones). */
export function AppHeader() {
  const crumbs = useHeaderBreadcrumbs()
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b-[0.5px] border-line px-3 md:px-5">
      <Tooltip>
        <TooltipTrigger
          render={<SidebarTrigger className="-ml-1 md:hidden" />}
        />
        <TooltipContent side="bottom">
          Toggle sidebar
          <KbdGroup>
            <Kbd>{MOD_KEY}</Kbd>
            <Kbd>B</Kbd>
          </KbdGroup>
        </TooltipContent>
      </Tooltip>
      {crumbs && (
        <>
          <Separator
            orientation="vertical"
            className="mr-1 md:hidden data-vertical:h-4 data-vertical:self-auto"
          />
          <div className="min-w-0 flex-1 md:-ml-1.5">{crumbs}</div>
        </>
      )}
      <div className="ml-auto shrink-0">
        <CommandButton />
      </div>
    </header>
  )
}

/** Returns null on routes with nothing to show (home, 404), so the header can drop its divider too. */
function useHeaderBreadcrumbs() {
  const { pathname } = useLocation()
  const browse = useMatch("/b/:bucket/*")

  if (browse?.params.bucket) {
    const splat = browse.params["*"] ?? ""
    return (
      <FileBreadcrumbs
        bucket={browse.params.bucket}
        prefix={splat ? `${splat}/` : ""}
      />
    )
  }

  if (pathname === "/") {
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem key="/">
            <BreadcrumbPage>Overview</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    )
  }

  for (const section of NAV_SECTIONS) {
    const item = section.items.find((i) => i.to === pathname)
    if (!item) continue
    return (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem
            key={`section:${section.label}`}
            className="hidden px-3 font-medium text-muted-foreground sm:inline-flex"
          >
            {section.label}
          </BreadcrumbItem>
          <BreadcrumbItem key={item.to}>
            <BreadcrumbSeparator className="hidden sm:inline-flex" />
            <BreadcrumbPage>{item.label}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    )
  }

  return null
}
