import { lazy, Suspense } from "react"
import { Link, useLocation } from "react-router-dom"
import {
  Database,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react"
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

// R1.1: the folder tree (and its animation library) loads after the shell; the flat bucket list shows until then.
const BucketTree = lazy(() => import("./bucket-tree"))

/** NFR-05: collapses to an icon rail on desktop (Ctrl/⌘+B or the toggle beside the logo) and becomes a sheet on mobile. */
export function AppSidebar() {
  const { pathname } = useLocation()
  const { data: me } = useMe()
  const sections = NAV_SECTIONS.filter(
    (s) => me && roleHasCapability(me.role, s.capability)
  )

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="flex-row items-center gap-1 group-data-[collapsible=icon]:flex-col">
        <SidebarMenu className="min-w-0 flex-1">
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="R2 Manager"
              render={<Link to="/" />}
            >
              <img
                className="shrink-0"
                src="/r2-manager-icon.svg"
                alt=""
                width={32}
                height={32}
              />
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-[15px] tracking-[-0.02em] text-foreground">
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
            <p className="px-2 text-xs text-destructive group-data-[collapsible=icon]:hidden">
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
        item={{ to, label: bucket, icon: Database }}
        isActive={pathname === to || pathname.startsWith(`${to}/`)}
      />
    )
  })
}

function NavLink({ item, isActive }: { item: NavItem; isActive: boolean }) {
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
        <Icon />
        <span>{item.label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

/** The desktop collapse/expand control, beside the logo (under it on the icon rail); on phones the header button opens the sheet instead. */
function CollapseToggle() {
  const { state, toggleSidebar, isMobile } = useSidebar()
  if (isMobile) return null
  const collapsed = state === "collapsed"
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar"
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            onClick={toggleSidebar}
            className="shrink-0 text-ink-3 hover:text-foreground"
          />
        }
      >
        {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
      </TooltipTrigger>
      <TooltipContent side={collapsed ? "right" : "bottom"}>
        {label}
        <KbdGroup>
          <Kbd>{MOD_KEY}</Kbd>
          <Kbd>B</Kbd>
        </KbdGroup>
      </TooltipContent>
    </Tooltip>
  )
}
