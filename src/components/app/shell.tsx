"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpenCheck,
  Cable,
  CreditCard,
  Eye,
  FlaskConical,
  Megaphone,
  Palette,
  Workflow,
  Check,
  ChevronsUpDown,
  Clapperboard,
  Compass,
  FolderKanban,
  GalleryHorizontalEnd,
  Globe,
  LayoutDashboard,
  Library,
  LifeBuoy,
  ListChecks,
  LogOut,
  Menu,
  MessagesSquare,
  PanelLeft,
  PanelsTopLeft,
  PenLine,
  Plus,
  Repeat,
  Rocket,
  Settings,
  Swords,
  Tag,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { LogoMark } from "@/components/logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/actions/auth";
import { markNotificationsRead } from "@/lib/actions/library";
import { canCreateWorkspace, switchWorkspace } from "@/lib/actions/workspace";
import type { NotificationRow } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { TimeAgo } from "./primitives";

type ShellProps = {
  children: React.ReactNode;
  user: { email: string; fullName: string };
  workspace: { id: string; name: string };
  workspaces: { id: string; name: string }[];
  planName: string;
  credits: { used: number; total: number };
  notifications: NotificationRow[];
  overdueTasks: number;
  localMode: boolean;
  viewOnly: boolean;
  billingNotice: { text: string; tone: "warning" | "info" } | null;
};

const NAV = [
  {
    items: [
      { href: "/app", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/app/launch", label: "Launch Path", icon: Rocket },
      { href: "/app/library", label: "Library", icon: Library },
      { href: "/app/activity", label: "Activity", icon: Activity },
    ],
  },
  {
    title: "Understand",
    items: [
      { href: "/app/knowledge", label: "Business Knowledge", icon: BookOpenCheck },
      { href: "/app/intelligence", label: "Website Audits", icon: Globe },
      { href: "/app/competitors", label: "Competitor Intelligence", icon: Swords },
      { href: "/app/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    title: "Create & improve",
    items: [
      { href: "/app/content", label: "Content Planner", icon: Clapperboard },
      { href: "/app/campaigns", label: "Campaigns", icon: Megaphone },
      { href: "/app/marketing", label: "Marketing Studio", icon: PenLine },
      { href: "/app/creative", label: "Creative Studio", icon: GalleryHorizontalEnd },
      { href: "/app/brand", label: "Brand & Personas", icon: Palette },
      { href: "/app/conversion", label: "Conversion Studio", icon: PanelsTopLeft },
      { href: "/app/pricing", label: "Pricing & Monetization", icon: Tag },
      { href: "/app/retention", label: "Onboarding & Retention", icon: Repeat },
    ],
  },
  {
    title: "Decide & execute",
    items: [
      { href: "/app/strategist", label: "Growth Strategist", icon: MessagesSquare },
      { href: "/app/planner", label: "Growth Planner", icon: Compass },
      { href: "/app/tasks", label: "Projects & Tasks", icon: ListChecks, badge: "tasks" },
      { href: "/app/experiments", label: "Experiments", icon: FlaskConical },
      { href: "/app/automations", label: "Automations", icon: Workflow },
    ],
  },
  {
    title: "Connect",
    items: [{ href: "/app/integrations", label: "Integrations", icon: Cable }],
  },
];

const ALL_ITEMS = [...NAV.flatMap((g) => g.items), { href: "/app/settings", label: "Settings", icon: Settings }];

export function AppShell(props: ShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("gos-sidebar") === "collapsed";
    // Reading a browser-only preference after hydration, to avoid a server mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(saved);
  }, []);

  useEffect(() => {
    // Close the mobile drawer on navigation.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  const toggle = () => {
    setCollapsed((c) => {
      window.localStorage.setItem("gos-sidebar", c ? "open" : "collapsed");
      return !c;
    });
  };

  const current = ALL_ITEMS.find((item) => ("exact" in item && item.exact ? pathname === item.href : pathname.startsWith(item.href)));

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="bg-primary text-primary-foreground sr-only z-[60] rounded-lg px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 60 : 248 }}
        className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r md:flex"
        data-no-print
      >
        <SidebarContent {...props} collapsed={collapsed} pathname={pathname} layoutGroup="desktop" />
      </motion.aside>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-charcoal/30 md:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              className="bg-background fixed inset-y-0 left-0 z-50 flex w-[268px] flex-col border-r md:hidden"
              role="dialog"
              aria-label="Navigation"
            >
              <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-3 p-1" aria-label="Close menu">
                <X className="size-4" />
              </button>
              <SidebarContent {...props} collapsed={false} pathname={pathname} layoutGroup="mobile" />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/85 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-4 backdrop-blur-md md:px-6" data-no-print>
          <button onClick={() => setMobileOpen(true)} className="hover:bg-muted -ml-1 rounded-md p-1.5 md:hidden" aria-label="Open menu">
            <Menu className="size-4.5" />
          </button>
          <button onClick={toggle} className="text-muted-foreground hover:bg-muted hover:text-foreground -ml-1.5 hidden rounded-md p-1.5 transition-colors md:block" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            <PanelLeft className="size-4" />
          </button>
          <span className="truncate text-[0.8125rem] font-medium">{current?.label ?? "Growth OS"}</span>
          <div className="ml-auto flex items-center gap-1.5">
            {props.localMode && (
              <span className="bg-amber-soft text-amber-ink mr-1 hidden rounded-md px-2 py-0.5 text-[0.6875rem] font-medium lg:inline" title="Using the embedded local database and local accounts. Configure Supabase for production.">
                Local mode
              </span>
            )}
            <CreditMeter {...props.credits} />
            <NotificationMenu notifications={props.notifications} />
            <UserMenu user={props.user} />
          </div>
        </header>
        {props.viewOnly && (
          <p className="bg-slate-soft text-slate-ink flex items-center gap-2 px-4 py-1.5 text-xs md:px-8" role="note"><Eye className="size-3.5 shrink-0" /> You have view-only access to this workspace. Ask an owner or admin if you need to make changes.</p>
        )}
        {props.billingNotice && (
          <Link href="/app/settings?tab=subscription" className={cn("flex items-center gap-2 px-4 py-1.5 text-xs md:px-8", props.billingNotice.tone === "warning" ? "bg-clay-soft text-clay-ink" : "bg-amber-soft text-amber-ink")} role="note"><CreditCard className="size-3.5 shrink-0" /> {props.billingNotice.text}</Link>
        )}
        <main id="main" tabIndex={-1} className="dot-bg flex-1 outline-none"><div className="mx-auto w-full max-w-[76rem] px-4 py-7 md:px-8 md:py-9">{props.children}</div></main>
      </div>
    </div>
  );
}

function SidebarContent({
  workspace,
  workspaces,
  planName,
  overdueTasks,
  collapsed,
  pathname,
  layoutGroup,
}: ShellProps & { collapsed: boolean; pathname: string; layoutGroup: string }) {
  return (
    <>
      <div className={cn("flex h-14 shrink-0 items-center", collapsed ? "justify-center" : "px-2")}>
        <WorkspaceSwitcher workspace={workspace} workspaces={workspaces} planName={planName} collapsed={collapsed} />
      </div>
      <nav className="flex-1 overflow-x-hidden overflow-y-auto px-2 pt-1 pb-3 [scrollbar-width:thin]" aria-label="Application">
        {NAV.map((group, i) => (
          <div key={i} className={cn(i > 0 && "mt-5")}>
            {group.title && !collapsed && <p className="section-label px-2.5 pb-1.5">{group.title}</p>}
            <ul className="space-y-px">
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} collapsed={collapsed} layoutGroup={layoutGroup} badge={"badge" in item && overdueTasks > 0 ? overdueTasks : undefined} />
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t p-2">
        <ul>
          <NavLink item={{ href: "/app/settings", label: "Settings", icon: Settings }} pathname={pathname} collapsed={collapsed} layoutGroup={layoutGroup} />
        </ul>
      </div>
    </>
  );
}

function NavLink({
  item,
  pathname,
  collapsed,
  layoutGroup,
  badge,
}: {
  item: { href: string; label: string; icon: React.ComponentType<{ className?: string }>; exact?: boolean };
  pathname: string;
  collapsed: boolean;
  layoutGroup: string;
  badge?: number;
}) {
  const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
  return (
    <li>
      <Link
        href={item.href}
        title={collapsed ? item.label : undefined}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex h-8 items-center gap-2.5 rounded-lg text-[0.8125rem] transition-colors duration-150",
          collapsed ? "justify-center" : "px-2.5",
          active ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground hover:bg-muted/70",
        )}
      >
        {active && (
          <motion.span layoutId={`nav-active-${layoutGroup}`} transition={{ type: "spring", stiffness: 420, damping: 34 }} className="bg-secondary absolute inset-0 rounded-lg">
            <span className="bg-primary absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full shadow-[0_0_8px_var(--primary)]" />
          </motion.span>
        )}
        <item.icon className={cn("relative size-[0.9375rem] shrink-0 transition-transform duration-200 ease-[var(--ease-spring)] group-hover:scale-115 group-hover:-rotate-6", active && "text-primary")} />
        {!collapsed && <span className="relative truncate">{item.label}</span>}
        {!collapsed && badge ? (
          <span className="bg-clay-soft text-clay-ink relative ml-auto rounded px-1 text-[0.625rem] font-medium" title={`${badge} overdue or due today`}>{badge}</span>
        ) : null}
      </Link>
    </li>
  );
}

function WorkspaceSwitcher({ workspace, workspaces, planName, collapsed }: { workspace: { id: string; name: string }; workspaces: { id: string; name: string }[]; planName: string; collapsed: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn("hover:bg-muted flex items-center gap-2 rounded-lg p-1.5 text-left transition-colors outline-none", !collapsed && "w-full", pending && "opacity-60")}
        aria-label="Switch workspace"
      >
        <LogoMark className="size-7 shrink-0" />
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] leading-tight font-medium">{workspace.name}</span>
              <span className="text-muted-foreground block text-[0.6875rem] leading-tight">{planName} plan</span>
            </span>
            <ChevronsUpDown className="text-muted-foreground size-3.5 shrink-0" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <p className="text-muted-foreground px-2 py-1.5 text-xs">Workspaces</p>
        {workspaces.map((w) => (
          <DropdownMenuItem
            key={w.id}
            onClick={() =>
              start(async () => {
                if (w.id === workspace.id) return;
                const result = await switchWorkspace(w.id);
                if (!result.ok) toast.error(result.error);
                else {
                  router.push("/app");
                  router.refresh();
                }
              })
            }
          >
            <span className="flex-1 truncate">{w.name}</span>
            {w.id === workspace.id && <Check className="size-3.5" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {workspaces.length > 1 && <DropdownMenuItem onClick={() => router.push("/app/portfolio")}><LayoutDashboard className="size-3.5" /> All workspaces</DropdownMenuItem>}
        <DropdownMenuItem
          onClick={() =>
            start(async () => {
              const result = await canCreateWorkspace();
              if (result.ok && !result.data.allowed) {
                toast.error(`Your plan allows ${result.data.max} workspace${result.data.max > 1 ? "s" : ""}. Upgrade to add more.`, {
                  action: { label: "View plans", onClick: () => router.push("/app/settings?tab=subscription") },
                });
              } else if (result.ok) router.push("/onboarding?new=1");
            })
          }
        >
          <Plus className="size-3.5" /> New workspace
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CreditMeter({ used, total }: { used: number; total: number }) {
  const pct = Math.min(100, (used / total) * 100);
  return (
    <Link href="/app/settings?tab=usage" className="hover:bg-muted mr-1 hidden items-center gap-2 rounded-md px-2 py-1 transition-colors sm:flex" title={`${used} of ${total} AI credits used this month`}>
      <span className="bg-secondary h-1 w-14 overflow-hidden rounded-full">
        <motion.span className={cn("block h-full rounded-full", pct > 85 ? "bg-destructive" : "bg-primary")} initial={{ width: 0 }} animate={{ width: `${pct}%` }} />
      </span>
      <span className="text-muted-foreground text-xs tabular-nums">{used}/{total}</span>
    </Link>
  );
}

function NotificationMenu({ notifications }: { notifications: NotificationRow[] }) {
  const unread = notifications.filter((n) => !n.read_at).length;
  const router = useRouter();
  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open && unread > 0) void markNotificationsRead().then(() => router.refresh());
      }}
    >
      <DropdownMenuTrigger className="hover:bg-muted relative rounded-md p-1.5 transition-colors outline-none" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell className="size-4" />
        {unread > 0 && <span className="bg-primary absolute top-1 right-1 size-1.5 rounded-full" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <p className="border-b px-3 py-2.5 text-[0.8125rem] font-medium">Notifications</p>
        {notifications.length === 0 ? (
          <p className="text-muted-foreground px-3 py-8 text-center text-[0.8125rem]">Nothing yet. Finished audits and plans will show up here.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {notifications.map((n) => (
              <DropdownMenuItem key={n.id} className="items-start rounded-none px-3 py-2.5" onClick={() => n.href && router.push(n.href)}>
                <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.8125rem]">{n.title}</span>
                  {n.body && <span className="text-muted-foreground block truncate text-xs">{n.body}</span>}
                  <span className="text-muted-foreground block text-[0.6875rem]"><TimeAgo date={n.created_at} /></span>
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ user }: { user: { email: string; fullName: string } }) {
  const router = useRouter();
  const initial = (user.fullName || user.email || "?").charAt(0).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="bg-primary text-primary-foreground ml-0.5 flex size-7 items-center justify-center rounded-lg text-xs font-medium outline-none transition-transform active:scale-95" aria-label="Account menu">
        {initial}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <div className="px-2 py-1.5">
          <p className="truncate text-[0.8125rem] font-medium">{user.fullName || "Your account"}</p>
          <p className="text-muted-foreground truncate text-xs">{user.email}</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/app/settings?tab=profile")}><User className="size-3.5" /> Profile</DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/app/tasks")}><FolderKanban className="size-3.5" /> My work</DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/app/settings")}><Settings className="size-3.5" /> Settings</DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/support")}><LifeBuoy className="size-3.5" /> Help and support</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut()}><LogOut className="size-3.5" /> Log out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
