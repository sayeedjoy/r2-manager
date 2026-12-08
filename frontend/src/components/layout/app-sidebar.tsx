import { lazy, Suspense, type ReactNode } from "react"
import { Link, useLocation } from "react-router-dom"
import { LayoutDashboard, PanelLeftClose, PanelLeftOpen } from "lucide-react"
import { roleHasCapability, usesPasswordLogin } from "@r2-manager/shared"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  useSidebar,
} from "@/components/ui/sidebar"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { MOD_KEY } from "@/features/command/commands"
import { useBuckets } from "@/hooks/use-listing"
import { useMe } from "@/hooks/use-me"
import { NAV_SECTIONS, bucketPath, type NavItem } from "./nav"
import { NavUser } from "./nav-user"
import { cn } from "@/lib/utils"
import { BucketIcon } from "@/features/buckets/bucket-icon"

// R1.1: the folder tree (and its animation library) loads after the shell; the flat bucket list shows until then.
const BucketTree = lazy(() => import("./bucket-tree"))

/** NFR-05: collapses to an icon rail on desktop (Ctrl/⌘+B or the toggle beside the logo) and becomes a sheet on mobile. */
export function AppSidebar() {
  const { pathname } = useLocation()
  const { data: me } = useMe()
  const sections = NAV_SECTIONS.filter(
    (s) => me && roleHasCapability(me.role, s.capability)
  )
  const { state, isMobile, toggleSidebar } = useSidebar()
  // On the collapsed rail the logo is the expand control: hovering it swaps in the expand icon. A separate toggle
  // under the logo looked like a stray nav item.
  const railLogo = state === "collapsed" && !isMobile

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="flex-row items-center gap-1 group-data-[collapsible=icon]:flex-col">
        <SidebarMenu className="min-w-0 flex-1">
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip={railLogo ? "Expand sidebar" : "R2 Manager"}
              {...(railLogo
                ? { onClick: toggleSidebar, "aria-label": "Expand sidebar" }
                : { render: <Link to="/" /> })}
              className="group/logo"
            >
              <span className="relative grid size-8 shrink-0 place-items-center">
                <img
                  className={cn(
                    "shrink-0 transition-opacity duration-150",
                    railLogo &&
                      "group-hover/logo:opacity-0 group-focus-visible/logo:opacity-0"
                  )}
                  src="/r2-manager-icon.svg"
                  alt=""
                  width={32}
                  height={32}
                />
                {railLogo && (
                  <PanelLeftOpen
                    aria-hidden
                    className="absolute size-4! text-foreground opacity-0 transition-opacity duration-150 group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100"
                  />
                )}
              </span>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate font-display text-sm font-medium tracking-tight text-foreground">
                  R2 Manager
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  Cloudflare R2
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <CollapseToggle />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <NavLink
                item={{ to: "/", label: "Overview", icon: LayoutDashboard }}
                isActive={pathname === "/"}
              />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <BucketsGroup pathname={pathname} />
        {sections.map((section) => (
          <SidebarGroup key={section.label}>
            <SidebarGroupLabel>{section.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items
                  .filter(
                    (item) =>
                      !item.passwordLoginOnly ||
                      (me && usesPasswordLogin(me.authMode))
                  )
                  .map((item) => (
                    <NavLink
                      key={item.to}
                      item={item}
                      isActive={pathname === item.to}
                    />
                  ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  )
}

/** FILE-01: only the buckets this user may browse; the server leaves denied ones out. */
function BucketsGroup({ pathname }: { pathname: string }) {
  const { data, isLoading, isError } = useBuckets()
  const { state, isMobile } = useSidebar()
  // The icon rail has no room for a tree, so it keeps one icon per bucket.
  const showTree =
    (isMobile || state === "expanded") && !!data && data.buckets.length > 0

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Buckets</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {isLoading &&
            Array.from({ length: 3 }, (_, i) => (
              <SidebarMenuItem key={i}>
                <SidebarMenuSkeleton showIcon />
              </SidebarMenuItem>
            ))}
          {isError && (
            <p className="px-2 text-xs text-danger-text group-data-[collapsible=icon]:hidden">
              Couldn't load buckets.
            </p>
          )}
          {data?.buckets.length === 0 && (
            <p className="px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              No buckets yet.
            </p>
          )}
          {data && !showTree && (
            <BucketLinks buckets={data.buckets} pathname={pathname} />
          )}
        </SidebarMenu>
        {showTree && (
          <Suspense
            fallback={
              <SidebarMenu>
                <BucketLinks buckets={data.buckets} pathname={pathname} />
              </SidebarMenu>
            }
          >
            <BucketTree buckets={data.buckets} />
          </Suspense>
        )}
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

function BucketLinks({
  buckets,
  pathname,
}: {
  buckets: string[]
  pathname: string
}) {
  return buckets.map((bucket) => {
    const to = bucketPath(bucket)
    return (
      <NavLink
        key={bucket}
        item={{ to, label: bucket }}
        iconNode={<BucketIcon bucket={bucket} />}
        isActive={pathname === to || pathname.startsWith(`${to}/`)}
      />
    )
  })
}

function NavLink({
  item,
  isActive,
  iconNode,
}: {
  item: Omit<NavItem, "icon"> & { icon?: NavItem["icon"] }
  isActive: boolean
  /** Drawn in place of `item.icon`, for icons that need props (a bucket's own icon). */
  iconNode?: ReactNode
}) {
  const { isMobile, setOpenMobile } = useSidebar()
  const Icon = item.icon

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={isActive}
        tooltip={item.label}
        render={
          <Link to={item.to} aria-current={isActive ? "page" : undefined} />
        }
        // On mobile the sidebar is a sheet over the page, so close it once the user picks somewhere to go.
        onClick={() => isMobile && setOpenMobile(false)}
      >
        {iconNode ?? (Icon && <Icon />)}
        <span className="truncate" title={item.label}>
          {item.label}
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

/** The desktop collapse control beside the logo. Phones open the sheet from the header; the collapsed rail expands from its logo. */
function CollapseToggle() {
  const { state, toggleSidebar, isMobile } = useSidebar()
  if (isMobile || state === "collapsed") return null
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Collapse sidebar"
            onClick={toggleSidebar}
            className="shrink-0 text-ink-3 hover:text-foreground"
          />
        }
      >
        <PanelLeftClose />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        Collapse sidebar
        <KbdGroup>
          <Kbd>{MOD_KEY}</Kbd>
          <Kbd>B</Kbd>
        </KbdGroup>
      </TooltipContent>
    </Tooltip>
  )
}
