"use client";

import {
  BarChart3,
  Bell,
  Bot,
  CalendarClock,
  ChevronsUpDown,
  ClipboardList,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftDashed,
  Palette,
  RotateCw,
  Settings,
  ShieldCheck,
  Sun,
  User,
  UserCircle,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, getStoredUser, getToken, hasValidSession, isTokenExpired, logout, redirectToLogin, storeUser, type Notification, type User as CurrentUser } from "../lib/api";
import { getNotificationRealtimeUrl } from "../lib/env";
import { leadFocusHref } from "../lib/lead-links";
import { formatWorkspaceDateTime, persistUserThemePreference, useWorkspaceSettings, type GeneralSettings } from "../lib/workspace-settings";

const primaryNav = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Leads", href: "/leads", icon: UsersRound },
  { label: "Clients", href: "/clients", icon: UserRound },
  { label: "Appointments", href: "/appointments", icon: CalendarClock },
  { label: "Projects", href: "/projects", icon: FolderKanban },
  { label: "Agents", href: "/agents", icon: Bot },
  { label: "User", href: "/user", icon: UserCircle },
  { label: "Audit Log", href: "/audit-log", icon: ClipboardList },
  { label: "Notifications", href: "/notifications", icon: Bell },
];

const agentNav = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Manage Leads", href: "/leads", icon: UsersRound },
  { label: "My Clients", href: "/clients", icon: UserRound },
  { label: "Appointments", href: "/appointments", icon: CalendarClock },
  { label: "Lead History", href: "/lead-history", icon: ClipboardList },
  { label: "Agent Settings", href: "/agent-settings", icon: Settings },
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "Profile", href: "/profile", icon: UserCircle },
];

type MobileNavItem = {
  label: string;
  href?: string;
  action?: "menu" | "signout";
  icon: LucideIcon;
  main?: boolean;
};

const managerMobileNav: MobileNavItem[] = [
  { label: "Home", href: "/dashboard", icon: LayoutDashboard },
  { label: "Leads", href: "/leads", icon: UsersRound },
  { label: "Menu", action: "menu", icon: Menu, main: true },
  { label: "Projects", href: "/projects", icon: FolderKanban },
  { label: "Users", href: "/user", icon: UserCircle },
];

const agentMobileNav: MobileNavItem[] = [
  { label: "Home", href: "/dashboard", icon: LayoutDashboard },
  { label: "Leads", href: "/leads", icon: UsersRound },
  { label: "Menu", action: "menu", icon: Menu, main: true },
  { label: "Appt", href: "/appointments", icon: CalendarClock },
  { label: "Settings", href: "/agent-settings", icon: Settings },
];

type AppShellProps = {
  title: string;
  description: string;
  eyebrow?: string;
  actions?: ReactNode;
  children: ReactNode;
};

type ShellHeaderState = {
  title: string;
  description: string;
  actions?: ReactNode;
};

const defaultShellHeader: ShellHeaderState = {
  title: "Dashboard",
  description: "SenangLead CRM workspace."
};

const ShellHeaderContext = createContext<{
  setHeader: (header: ShellHeaderState) => void;
} | null>(null);

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function TeamAvatar({ name, sizeClass = "size-8", imageUrl }: { name: string; sizeClass?: string; imageUrl?: string | null }) {
  const [hasImage, setHasImage] = useState(Boolean(imageUrl));
  const initials = getInitials(name);

  return (
    <div className="avatar">
      <div className={`mask mask-squircle relative grid ${sizeClass} place-items-center overflow-hidden bg-primary text-primary-content`}>
        <span className="absolute inset-0 grid place-items-center text-xs/none font-medium">{initials}</span>
        {imageUrl && hasImage ? (
          <img
            className="absolute inset-0 size-full object-cover"
            alt="Avatar"
            src={imageUrl}
            onError={() => setHasImage(false)}
          />
        ) : null}
      </div>
    </div>
  );
}

function Sidebar({ sidebarTheme, general, onSignOut }: { sidebarTheme?: "light" | "dark"; general: GeneralSettings; onSignOut: () => void }) {
  const pathname = usePathname();
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCurrentUser(getStoredUser());
  }, []);

  useEffect(() => {
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!profileOpen) return;

    function handleOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (profileRef.current?.contains(target)) return;
      setProfileOpen(false);
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setProfileOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsidePointer, true);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer, true);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [profileOpen]);

  const displayName = currentUser?.name ?? "Workspace User";
  const role = currentUser?.role ?? "guest";
  const visibleNav = role === "agent" ? agentNav : primaryNav;
  const userLoading = !currentUser;

  return (
    <aside id="layout-sidebar" {...(sidebarTheme ? { "data-theme": sidebarTheme } : {})} className="sidebar-menu flex flex-col">
      <div className="flex h-16 min-h-16 items-center justify-between gap-3 ps-5 pe-4">
        <Link href="/dashboard" className="flex items-center gap-3">
          <div className="grid size-9 place-items-center overflow-hidden rounded-box bg-base-100">
            <img className="size-full object-contain" src="/images/senangLead%20app%20icon.png" alt="SenangLead" />
          </div>
          <div>
            <p className="text-base font-semibold leading-tight">{general.workspaceName}</p>
            <p className="text-xs text-base-content/60">{general.region} workspace</p>
          </div>
        </Link>
        {/* <label htmlFor="layout-sidebar-hover-trigger" title="Toggle sidebar hover" className="btn btn-circle btn-ghost btn-sm relative max-lg:hidden">
          <PanelLeftClose size={18} className="absolute opacity-100 transition-all duration-300 group-has-[[id=layout-sidebar-hover-trigger]:checked]/html:opacity-0" />
          <PanelLeftDashed size={18} className="absolute opacity-0 transition-all duration-300 group-has-[[id=layout-sidebar-hover-trigger]:checked]/html:opacity-100" />
        </label> */}
      </div>

      <div className="relative min-h-0 grow">
        <nav className="size-full overflow-y-auto">
          <div className="mb-3 space-y-0.5 px-2.5">
            <p className="menu-label px-2.5 pt-3 pb-1.5 first:pt-0">Menu</p>
            <div className="space-y-0.5">
              {userLoading ? (
                Array.from({ length: 6 }).map((_, index) => (
                  <div className="menu-item" key={index}>
                    <span className="skeleton size-4 rounded-box" />
                    <span className="skeleton h-4 w-28" />
                  </div>
                ))
              ) : (
                visibleNav.map(({ label, href, icon: Icon }) => (
                  <Link key={href} href={href} className={`menu-item ${pathname === href ? "active" : ""}`}>
                    <Icon size={16} />
                    <span className="grow">{label}</span>
                  </Link>
                ))
              )}
            </div>

            {!userLoading ? (
              <>
                <p className="menu-label px-2.5 pt-3 pb-1.5">Workspace</p>
                {role === "admin" ? (
                  <Link href="/settings" className={`menu-item ${pathname === "/settings" ? "active" : ""}`}>
                    <Settings size={16} />
                    <span className="grow">Settings</span>
                  </Link>
                ) : null}
                <button type="button" className="menu-item w-full" onClick={onSignOut}>
                  <LogOut size={16} />
                  <span className="grow text-left">Sign out</span>
                </button>
              </>
            ) : null}
          </div>
        </nav>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-linear-to-t from-base-100/80 to-transparent" />
      </div>

      <div className="mb-2 border-t border-dashed border-base-300 pt-2">
        <div ref={profileRef} className={`dropdown dropdown-top dropdown-end w-full ${profileOpen ? "dropdown-open" : ""}`}>
          <button type="button" className="mx-2 flex w-[calc(100%-1rem)] cursor-pointer items-center gap-2.5 rounded-box bg-base-200 px-3 py-2 text-left transition-all hover:bg-base-300" onClick={() => setProfileOpen((open) => !open)} aria-expanded={profileOpen}>
            {userLoading ? <span className="skeleton size-8 rounded-box" /> : <TeamAvatar name={displayName} />}
            <div className="grow space-y-1">
              {userLoading ? (
                <>
                  <div className="skeleton h-4 w-28" />
                  <div className="skeleton h-3 w-16" />
                </>
              ) : (
                <>
                  <p className="text-sm font-medium">{displayName}</p>
                  <p className="text-xs text-base-content/60 capitalize">{role}</p>
                </>
              )}
            </div>
            {!userLoading ? <ChevronsUpDown size={16} className="text-base-content/60" /> : null}
          </button>
          {profileOpen ? (
            <ul role="menu" className="dropdown-content menu mb-1 w-48 rounded-box bg-base-100 p-1 shadow-[0px_-10px_40px_0px] shadow-base-content/4">
              <li><Link href="/profile"><User size={16} /><span>My Profile</span></Link></li>
              {role === "admin" ? <li><Link href="/settings"><Settings size={16} /><span>Settings</span></Link></li> : null}
              <li><a><HelpCircle size={16} /><span>Help</span></a></li>
              <li><a><Bell size={16} /><span>Notification</span></a></li>
              <li><button type="button" onClick={onSignOut}><LogOut size={16} /><span>Sign out</span></button></li>
            </ul>
          ) : null}
        </div>
      </div>
    </aside>
  );
}

function CustomizationDrawer({
  selectedTheme,
  selectedSidebarTheme,
  onThemeChange,
  onSidebarThemeChange,
  role,
}: {
  selectedTheme: string;
  selectedSidebarTheme: "auto" | "light" | "dark";
  onThemeChange: (theme: string) => void;
  onSidebarThemeChange: (theme: "auto" | "light" | "dark") => void;
  role?: string;
}) {
  const quickThemes = ["arsenal", "light", "dark", "dim", "corporate", "business"];

  return (
    <div className="drawer drawer-end">
      <input id="layout-rightbar-drawer" className="drawer-toggle" type="checkbox" />
      <div className="drawer-side z-[160]">
        <label htmlFor="layout-rightbar-drawer" aria-label="close sidebar" className="drawer-overlay" />
        <div className="flex h-full w-76 flex-col bg-base-100 text-base-content sm:w-96">
          <div className="flex h-16 min-h-16 items-center justify-between border-b border-base-200 bg-base-200/30 px-5">
            <p className="text-lg font-medium">Customization</p>
            <div className="inline-flex gap-1">
              <button className="btn btn-ghost btn-sm btn-circle relative" aria-label="Reset" onClick={() => onThemeChange("nexus")}>
                <RotateCw size={18} />
              </button>
              <label htmlFor="layout-rightbar-drawer" aria-label="close sidebar" className="btn btn-ghost btn-sm btn-circle">
                <X size={18} />
              </label>
            </div>
          </div>
          <div className="grow overflow-auto p-4 sm:p-5">
            <p className="font-medium">Theme</p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {quickThemes.map((theme) => (
                <button key={theme} type="button" data-theme={theme} onClick={() => onThemeChange(theme)} className="rounded-box group relative cursor-pointer text-left">
                  <div className="rounded-box bg-base-200 pt-5 pb-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <span className="h-6 w-2 rounded-box bg-primary sm:w-3" />
                      <span className="h-6 w-2 rounded-box bg-secondary sm:w-3" />
                      <span className="h-6 w-2 rounded-box bg-accent sm:w-3" />
                      <span className="h-6 w-2 rounded-box bg-success sm:w-3" />
                    </div>
                    <p className="mt-1.5 text-sm capitalize sm:text-base">{theme}</p>
                  </div>
                  <span className={`absolute inset-e-2 top-2 rounded-full bg-primary text-primary-content transition-all ${selectedTheme === theme ? "p-1 opacity-100" : "p-0 opacity-0"}`} />
                </button>
              ))}
            </div>
            {role === "admin" ? (
              <Link
                href="/settings?section=theme"
                className="btn btn-outline mt-4 w-full justify-start"
                onClick={() => window.dispatchEvent(new CustomEvent("settings-section-requested", { detail: "theme" }))}
              >
                <Palette size={17} />
                More theme settings
              </Link>
            ) : null}
            <p className="mt-6 font-medium">Sidebar</p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <button
                type="button"
                className={`inline-flex items-center justify-center gap-2 rounded-box border p-2 ${
                  selectedSidebarTheme === "auto" ? "border-primary bg-primary text-primary-content" : "border-base-300 bg-base-200"
                }`}
                onClick={() => onSidebarThemeChange("auto")}
              >
                Auto
              </button>
              <button
                type="button"
                className={`inline-flex items-center justify-center gap-2 rounded-box border p-2 ${
                  selectedSidebarTheme === "light" ? "border-primary bg-primary text-primary-content" : "border-base-300 bg-base-200"
                }`}
                onClick={() => onSidebarThemeChange("light")}
              >
                <Sun size={18} />
                Light
              </button>
              <button
                type="button"
                className={`inline-flex items-center justify-center gap-2 rounded-box border p-2 ${
                  selectedSidebarTheme === "dark" ? "border-primary bg-primary text-primary-content" : "border-base-300 bg-base-200"
                }`}
                onClick={() => onSidebarThemeChange("dark")}
              >
                <Moon size={18} />
                Dark
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function notificationLeadHref(notification: Notification) {
  if (notification.lead) return leadFocusHref(notification.lead);
  const leadName = notification.metadata?.leadName;
  return leadFocusHref({ id: notification.leadId, fullName: leadName ? String(leadName) : null });
}

function NotificationDropdown({
  unread,
  general,
  onRefresh,
  onOpenChange
}: {
  unread: number;
  general: GeneralSettings;
  onRefresh: (summary?: { total: number; unread: number }) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [visibleNewIds, setVisibleNewIds] = useState<Set<string>>(() => new Set());
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const visibleNewCount = visibleNewIds.size;

  useEffect(() => {
    onOpenChange?.(open);
  }, [onOpenChange, open]);

  async function openDropdown() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (!nextOpen) {
      setVisibleNewIds(new Set());
      return;
    }

    await loadDropdownItems(true);
  }

  async function loadDropdownItems(markRead: boolean) {
    setLoading(true);
    try {
      const rows = await api.notifications({ page: 1, limit: 5 });
      setItems(rows.items);
      if (markRead) {
        setVisibleNewIds(new Set(rows.items.filter((item) => !item.readAt).map((item) => item.id)));
      }
      if (markRead && unread > 0) {
        const summary = await api.markAllNotificationsRead();
        onRefresh(summary);
      }
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;

    function refreshOpenDropdown() {
      loadDropdownItems(false);
    }

    window.addEventListener("notifications-updated", refreshOpenDropdown);
    return () => window.removeEventListener("notifications-updated", refreshOpenDropdown);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handleOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (dropdownRef.current?.contains(target)) return;
      setVisibleNewIds(new Set());
      setOpen(false);
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setVisibleNewIds(new Set());
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointer, true);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer, true);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div ref={dropdownRef} className={`dropdown dropdown-end ${open ? "dropdown-open" : ""}`}>
      <button type="button" className="btn btn-ghost btn-circle btn-sm relative min-h-10 h-10 w-10 lg:min-h-8 lg:h-8 lg:w-8" aria-label="Notifications" aria-expanded={open} onClick={openDropdown}>
        <Bell size={18} />
        {unread ? <span className="badge badge-primary badge-xs absolute -right-0.5 -top-0.5 min-w-4 px-1 text-[10px]">{unread > 9 ? "9+" : unread}</span> : null}
      </button>
      {open ? (
        <div className="dropdown-content fixed left-3 right-3 top-16 z-[220] max-h-[calc(100dvh-5rem)] w-auto overflow-hidden rounded-box border border-base-content/20 bg-base-100 shadow-[0_18px_55px_rgba(0,0,0,0.28)] ring-1 ring-base-content/10 sm:left-auto sm:right-3 sm:top-14 sm:w-[22rem] lg:absolute lg:right-0 lg:top-auto lg:mt-2">
          <div className="h-0.5 bg-primary" />
          <div className="flex items-center justify-between border-b border-base-content/15 px-3 py-2">
            <p className="text-sm font-semibold">Notifications</p>
            <span className="text-xs text-base-content/55">{visibleNewCount ? `${visibleNewCount} new` : "Up to date"}</span>
          </div>
          <div className="max-h-[calc(100dvh-11rem)] overflow-y-auto p-1 sm:max-h-80">
            {loading ? (
              Array.from({ length: 3 }).map((_, index) => (
                <div className="rounded-box p-2" key={index}>
                  <div className="skeleton h-4 w-32" />
                  <div className="skeleton mt-2 h-3 w-52" />
                </div>
              ))
            ) : null}
            {!loading && items.map((notification) => (
              <Link
                key={notification.id}
                href={notificationLeadHref(notification)}
                className="block rounded-box p-2 hover:bg-base-200"
                onClick={() => {
                  setVisibleNewIds(new Set());
                  setOpen(false);
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{notification.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-base-content/65">{notification.body}</p>
                  </div>
                  {!notification.readAt || visibleNewIds.has(notification.id) ? <span className="status status-primary mt-1 shrink-0" /> : null}
                </div>
                <p className="mt-1 text-[11px] text-base-content/45">{formatWorkspaceDateTime(notification.createdAt, general)}</p>
              </Link>
            ))}
            {!loading && items.length === 0 ? (
              <div className="p-4 text-center text-sm text-base-content/60">No notifications yet.</div>
            ) : null}
          </div>
          <div className="border-t border-base-content/15 p-2">
            <Link
              href="/notifications"
              className="btn btn-primary btn-sm w-full"
              onClick={() => {
                setVisibleNewIds(new Set());
                setOpen(false);
              }}
            >
              View all
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ShellProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const general = useWorkspaceSettings();
  const [header, setHeader] = useState<ShellHeaderState>(defaultShellHeader);
  const [selectedTheme, setSelectedTheme] = useState("nexus");
  const [selectedSidebarTheme, setSelectedSidebarTheme] = useState<"auto" | "light" | "dark">("auto");
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [userLoaded, setUserLoaded] = useState(false);
  const [notificationSummary, setNotificationSummary] = useState({ total: 0, unread: 0 });
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [desktopProfileOpen, setDesktopProfileOpen] = useState(false);
  const [notificationDropdownOpen, setNotificationDropdownOpen] = useState(false);
  const [hideMobileTopbar, setHideMobileTopbar] = useState(false);
  const [hideMobileBottomNav, setHideMobileBottomNav] = useState(false);
  const mobileProfileRef = useRef<HTMLDivElement | null>(null);
  const desktopProfileRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const shellContext = useMemo(() => ({ setHeader }), []);
  const isPublicRoute = pathname === "/login";

  useEffect(() => {
    if (!isPublicRoute && !hasValidSession()) {
      redirectToLogin("expired");
      return;
    }

    const storedUser = getStoredUser();
    const storedTheme = storedUser?.preferences?.theme || window.localStorage.getItem("nexus-theme") || "nexus";
    const storedSidebarValue = window.localStorage.getItem("nexus-sidebar-theme");
    const userSidebarTheme = storedUser?.preferences?.sidebarTheme;
    const storedSidebarTheme = userSidebarTheme === "auto" || userSidebarTheme === "light" || userSidebarTheme === "dark"
      ? userSidebarTheme
      : storedSidebarValue === "light" || storedSidebarValue === "dark" ? storedSidebarValue : "auto";
    setSelectedTheme(storedTheme);
    setSelectedSidebarTheme(storedSidebarTheme);
    setCurrentUser(storedUser);
    setUserLoaded(Boolean(storedUser));
    if (!isPublicRoute) {
      api.me()
        .then((user) => {
          storeUser(user);
          setCurrentUser(user);
        })
        .catch(() => undefined)
        .finally(() => setUserLoaded(true));
    }
  }, [isPublicRoute, pathname]);

  useEffect(() => {
    if (isPublicRoute || !currentUser) return;

    function loadNotificationSummary() {
      api.notificationSummary()
        .then(setNotificationSummary)
        .catch(() => undefined);
    }

    loadNotificationSummary();
    window.addEventListener("notifications-updated", loadNotificationSummary);
    return () => window.removeEventListener("notifications-updated", loadNotificationSummary);
  }, [currentUser, isPublicRoute, pathname]);

  useEffect(() => {
    if (isPublicRoute || !currentUser) return;
    const token = getToken();
    if (!token || isTokenExpired(token)) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let fallbackTimer: number | null = null;
    let reconnectAttempts = 0;
    let closedByComponent = false;

    const refreshSummary = () => {
      api.notificationSummary()
        .then((summary) => {
          setNotificationSummary(summary);
          window.dispatchEvent(new Event("notifications-updated"));
        })
        .catch(() => undefined);
    };

    const connect = async () => {
      const { ticket } = await api.realtimeTicket();
      if (closedByComponent) return;
      socket = new WebSocket(getNotificationRealtimeUrl(ticket));

      socket.onopen = () => {
        reconnectAttempts = 0;
        if (fallbackTimer) {
          window.clearInterval(fallbackTimer);
          fallbackTimer = null;
        }
      };

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as { type?: string };
          if (payload.type?.startsWith("notification.")) {
            refreshSummary();
          }
        } catch {
          // Ignore non-JSON keepalive or proxy messages.
        }
      };

      socket.onclose = () => {
        if (closedByComponent) return;
        if (reconnectAttempts >= 5) {
          if (!fallbackTimer) {
            fallbackTimer = window.setInterval(refreshSummary, 30000);
          }
          return;
        }
        const delay = Math.min(30000, 1000 * 2 ** reconnectAttempts);
        reconnectAttempts += 1;
        reconnectTimer = window.setTimeout(() => {
          connect().catch(() => undefined);
        }, delay);
      };
    };

    connect().catch(() => undefined);

    return () => {
      closedByComponent = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (fallbackTimer) window.clearInterval(fallbackTimer);
      socket?.close();
    };
  }, [currentUser, isPublicRoute]);

  function applyShellTheme(theme: string) {
    setSelectedTheme(theme);
    persistUserThemePreference(theme);
    saveUserPreferences({ theme, sidebarTheme: "auto" });
    applySidebarTheme("auto", false);
  }

  function saveUserPreferences(preferences: { theme?: string; sidebarTheme?: "auto" | "light" | "dark" }) {
    api.updateMyPreferences(preferences)
      .then((user) => {
        storeUser(user);
        setCurrentUser(user);
      })
      .catch(() => undefined);
  }

  function applySidebarTheme(theme: "auto" | "light" | "dark", save = true) {
    setSelectedSidebarTheme(theme);
    if (theme === "auto") {
      window.localStorage.removeItem("nexus-sidebar-theme");
    } else {
      window.localStorage.setItem("nexus-sidebar-theme", theme);
    }
    if (save) saveUserPreferences({ sidebarTheme: theme });
  }

  function openCustomizationDrawer() {
    const drawer = document.getElementById("layout-rightbar-drawer");
    if (drawer instanceof HTMLInputElement) drawer.checked = true;
    setMobileProfileOpen(false);
    setDesktopProfileOpen(false);
  }

  function closeProfileMenus() {
    setMobileProfileOpen(false);
    setDesktopProfileOpen(false);
  }

  useEffect(() => {
    if (!mobileProfileOpen && !desktopProfileOpen) return;

    function handleOutsidePointer(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (mobileProfileRef.current?.contains(target) || desktopProfileRef.current?.contains(target)) return;
      closeProfileMenus();
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") closeProfileMenus();
    }

    document.addEventListener("pointerdown", handleOutsidePointer, true);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointer, true);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [mobileProfileOpen, desktopProfileOpen]);

  function handleSignOut() {
    logout();
    closeProfileMenus();
    router.replace("/login?reason=signed-out");
  }

  useEffect(() => {
    closeProfileMenus();
  }, [pathname]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const scrollElement = container;

    let previousTop = scrollElement.scrollTop;
    function handleScroll() {
      const currentTop = scrollElement.scrollTop;
      const scrollingDown = currentTop > previousTop;
      const shouldHideChrome = currentTop > 24 && scrollingDown && !mobileProfileOpen && !notificationDropdownOpen;
      setHideMobileTopbar(shouldHideChrome);
      setHideMobileBottomNav(shouldHideChrome);
      previousTop = currentTop;
    }

    scrollElement.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => scrollElement.removeEventListener("scroll", handleScroll);
  }, [mobileProfileOpen, notificationDropdownOpen, pathname]);

  const topbarName = currentUser?.name ?? "";
  const userLoading = !currentUser;
  const unreadNotifications = notificationSummary.unread;

  if (isPublicRoute) {
    return <>{children}</>;
  }

  return (
    <ShellHeaderContext.Provider value={shellContext}>
    <main className="size-full bg-base-100">
      <div className="flex">
        <input id="layout-sidebar-toggle-trigger" className="hidden" aria-label="Toggle layout sidebar" type="checkbox" />
        <input id="layout-sidebar-hover-trigger" className="hidden" aria-label="Dense layout sidebar" type="checkbox" />
        <Sidebar sidebarTheme={selectedSidebarTheme === "auto" ? undefined : selectedSidebarTheme} general={general} onSignOut={handleSignOut} />
        <label htmlFor="layout-sidebar-toggle-trigger" id="layout-sidebar-backdrop" />

        <div ref={scrollContainerRef} className="flex h-dvh min-w-0 grow flex-col overflow-y-auto bg-base-200">
          <div role="navigation" aria-label="Mobile navbar" className={`sticky top-0 flex h-14 min-h-14 items-center justify-between border-b border-base-300 bg-base-200 px-3 transition-transform duration-200 lg:hidden ${hideMobileTopbar ? "-translate-y-full" : "translate-y-0"} ${mobileProfileOpen || notificationDropdownOpen ? "z-[180]" : "z-[40]"}`}>
            <Link href="/dashboard" className="flex min-w-0 items-center gap-2">
              <span className="grid size-9 place-items-center overflow-hidden rounded-box bg-base-100">
                <img className="size-full object-contain" src="/images/senangLead%20app%20icon.png" alt="SenangLead" />
              </span>
              <span className="truncate text-sm font-semibold">{general.workspaceName}</span>
            </Link>
            <div className="inline-flex items-center gap-0.5">
              <button type="button" className="btn btn-ghost btn-circle btn-sm h-10 min-h-10 w-10" aria-label="Customization" onClick={openCustomizationDrawer}>
                <Settings size={18} />
              </button>
              <NotificationDropdown unread={unreadNotifications} general={general} onRefresh={(summary) => summary ? setNotificationSummary(summary) : undefined} onOpenChange={setNotificationDropdownOpen} />
              <div ref={mobileProfileRef} className={`dropdown dropdown-end ${mobileProfileOpen ? "dropdown-open" : ""}`}>
                <button type="button" className="btn btn-ghost btn-square btn-sm h-10 min-h-10 w-10" onClick={() => setMobileProfileOpen((open) => !open)} aria-expanded={mobileProfileOpen} aria-label="Open profile menu" disabled={userLoading}>
                  {userLoading ? <span className="skeleton size-8 rounded-box" /> : <TeamAvatar name={topbarName} />}
                </button>
                {mobileProfileOpen ? (
                  <>
                    <ul role="menu" className="dropdown-content menu z-[155] mt-1 w-48 rounded-box border border-base-300 bg-base-100 p-1 shadow-[0px_10px_40px_0px] shadow-base-content/10">
                      <li><Link href="/profile" onClick={closeProfileMenus}><User size={16} /><span>My Profile</span></Link></li>
                      {currentUser?.role === "admin" ? <li><Link href="/settings" onClick={closeProfileMenus}><Settings size={16} /><span>Settings</span></Link></li> : null}
                      <li><button type="button" onClick={closeProfileMenus}><HelpCircle size={16} /><span>Help</span></button></li>
                      <li><Link href="/notifications" onClick={closeProfileMenus}><Bell size={16} /><span>Notifications</span></Link></li>
                      <li><button type="button" onClick={handleSignOut}><LogOut size={16} /><span>Sign out</span></button></li>
                    </ul>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div role="navigation" aria-label="Navbar" className="sticky top-0 z-[110] hidden h-16 min-h-16 items-center justify-between border-b border-base-300 bg-base-200 px-3 lg:flex" id="layout-topbar">
            <div className="inline-flex items-center gap-3">
              <label className="btn btn-square btn-ghost btn-sm" aria-label="Leftmenu toggle" htmlFor="layout-sidebar-toggle-trigger">
                <Menu size={20} />
              </label>
              </div>
            <div className="inline-flex items-center gap-0.5">
              <button type="button" className="btn btn-ghost btn-circle btn-sm" aria-label="Customization" onClick={openCustomizationDrawer}>
                <Settings size={18} />
              </button>
              <NotificationDropdown unread={unreadNotifications} general={general} onRefresh={(summary) => summary ? setNotificationSummary(summary) : undefined} />
              <div ref={desktopProfileRef} className={`dropdown dropdown-end ${desktopProfileOpen ? "dropdown-open" : ""}`}>
                <button type="button" className="btn btn-ghost max-sm:btn-square gap-2 px-1.5" onClick={() => setDesktopProfileOpen((open) => !open)} aria-expanded={desktopProfileOpen} aria-label="Open profile menu" disabled={userLoading}>
                  {userLoading ? <span className="skeleton size-8 rounded-box" /> : <TeamAvatar name={topbarName} />}
                  <div className="text-start max-sm:hidden">
                    {userLoading ? (
                      <>
                        <div className="skeleton h-3.5 w-24" />
                        <div className="skeleton mt-1 h-3 w-14" />
                      </>
                    ) : (
                      <>
                        <p className="text-sm/none">{topbarName}</p>
                        <p className="text-base-content/50 mt-0.5 text-xs/none capitalize">{currentUser.role}</p>
                      </>
                    )}
                  </div>
                </button>
                {desktopProfileOpen ? (
                  <>
                    <ul role="menu" className="dropdown-content menu z-50 mt-1 w-48 rounded-box border border-base-300 bg-base-100 p-1 shadow-[0px_10px_40px_0px] shadow-base-content/10">
                      <li><Link href="/profile" onClick={closeProfileMenus}><User size={16} /><span>My Profile</span></Link></li>
                      {currentUser?.role === "admin" ? <li><Link href="/settings" onClick={closeProfileMenus}><Settings size={16} /><span>Settings</span></Link></li> : null}
                      <li><button type="button" onClick={closeProfileMenus}><HelpCircle size={16} /><span>Help</span></button></li>
                      <li><Link href="/notifications" onClick={closeProfileMenus}><Bell size={16} /><span>Notifications</span></Link></li>
                      <li><button type="button" onClick={handleSignOut}><LogOut size={16} /><span>Sign out</span></button></li>
                    </ul>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <section className="px-4 pt-3 lg:hidden">
            <div className="flex flex-col items-start gap-2">
              <h1 className="min-w-0 truncate text-lg font-semibold">{header.title}</h1>
              {header.actions ? <div className="w-full min-w-0">{header.actions}</div> : null}
            </div>
          </section>

          <section className="hidden px-3 pt-3 sm:px-4 sm:pt-4 lg:block lg:px-6">
            <div className="rounded-box border border-base-300 bg-base-100 p-4 shadow-sm sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0">
                  <h1 className="break-words text-xl font-semibold tracking-normal sm:text-2xl lg:text-3xl">{header.title}</h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-base-content/65">{header.description}</p>
                </div>
                {header.actions ? <div className="flex w-full flex-wrap gap-2 lg:w-auto">{header.actions}</div> : null}
              </div>
            </div>
          </section>

          <section className="p-3 pb-24 sm:p-4 sm:pb-24 lg:p-6">{children}</section>

          <footer className="-mt-2 hidden items-center justify-between px-3 pb-4 text-sm text-base-content/60 sm:px-6 lg:flex">
            <p><span className="text-primary">{general.workspaceName}</span> CRM workspace</p>
            {currentUser?.role === "admin" ? (
              <Link aria-label="Open settings" className="group flex size-9 items-center gap-2 overflow-hidden rounded-full bg-primary px-2.5 py-0.5 font-medium text-primary-content opacity-50 transition-all hover:w-26 hover:opacity-100" href="/settings">
                <Settings size={18} />
                <span className="hidden text-sm text-nowrap group-hover:block">Settings</span>
              </Link>
            ) : null}
          </footer>
        </div>
      </div>
      {userLoaded && currentUser ? (
        <MobileBottomNav
          role={currentUser.role}
          sidebarTheme={selectedSidebarTheme === "auto" ? undefined : selectedSidebarTheme}
          hidden={hideMobileBottomNav}
          onSignOut={handleSignOut}
        />
      ) : null}
      <CustomizationDrawer
        selectedTheme={selectedTheme}
        selectedSidebarTheme={selectedSidebarTheme}
        onThemeChange={applyShellTheme}
        onSidebarThemeChange={applySidebarTheme}
        role={currentUser?.role}
      />
    </main>
    </ShellHeaderContext.Provider>
  );
}

function MobileBottomNav({
  role,
  sidebarTheme,
  hidden,
  onSignOut
}: {
  role?: string;
  sidebarTheme?: "light" | "dark";
  hidden: boolean;
  onSignOut: () => void;
}) {
  const pathname = usePathname();
  const nav = role === "agent" ? agentMobileNav : managerMobileNav;
  const fullNav = role === "agent" ? agentNav : primaryNav;
  const [menuOpen, setMenuOpen] = useState(false);
  const quickHrefs = new Set(nav.map((item) => item.href).filter(Boolean));
  const moreNav = fullNav.filter((item) => !quickHrefs.has(item.href));
  const workspaceNav: MobileNavItem[] = [
    { label: "Profile", href: "/profile", icon: UserCircle },
    ...(role === "admin" ? [{ label: "Settings", href: "/settings", icon: Settings } as MobileNavItem] : []),
    { label: "Sign out", action: "signout", icon: LogOut }
  ];

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        className={`fixed inset-0 z-[230] bg-neutral/35 transition-opacity duration-300 lg:hidden ${menuOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
        aria-label="Close mobile menu"
        onClick={() => setMenuOpen(false)}
      />
      <section
        {...(sidebarTheme ? { "data-theme": sidebarTheme } : {})}
        className={`fixed inset-x-0 bottom-[calc(4.8rem+max(env(safe-area-inset-bottom),0px))] z-[240] mx-auto max-w-md px-3 transition-all duration-300 ease-out lg:hidden ${
          menuOpen ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
        }`}
        aria-hidden={!menuOpen}
      >
        <div className="rounded-box border border-base-300 bg-base-100 shadow-[0_-20px_60px_rgba(0,0,0,0.18)]">
          <div className="flex items-center justify-between border-b border-base-300 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">All Menu</p>
              <p className="text-xs text-base-content/55">Quick access to your workspace</p>
            </div>
            <button type="button" className="btn btn-ghost btn-circle btn-sm" aria-label="Close menu" onClick={() => setMenuOpen(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="max-h-[58dvh] overflow-y-auto p-3">
            <div className="grid grid-cols-3 gap-2">
              {moreNav.map(({ label, href, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`grid min-h-20 place-items-center rounded-box border p-2 text-center transition ${
                      active ? "border-primary bg-primary/10 text-primary" : "border-base-300 bg-base-200/70"
                    }`}
                  >
                    <Icon size={20} />
                    <span className="mt-1 max-w-full truncate text-xs font-semibold">{label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="mt-3 grid gap-2 border-t border-base-300 pt-3">
              {workspaceNav.map(({ label, href, action, icon: Icon }) => {
                const content = (
                  <>
                    <span className="grid size-9 place-items-center rounded-box bg-base-200">
                      <Icon size={18} />
                    </span>
                    <span className="text-sm font-medium">{label}</span>
                  </>
                );
                if (action === "signout") {
                  return (
                    <button
                      key={label}
                      type="button"
                      className="flex items-center gap-3 rounded-box border border-base-300 bg-base-100 p-2 text-left text-error"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                    >
                      {content}
                    </button>
                  );
                }
                return (
                  <Link key={href} href={href ?? "/profile"} className="flex items-center gap-3 rounded-box border border-base-300 bg-base-100 p-2">
                    {content}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      <nav
        {...(sidebarTheme ? { "data-theme": sidebarTheme } : {})}
        className={`fixed inset-x-0 bottom-0 z-[250] border-t border-base-300 bg-base-100/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-10px_35px_rgba(0,0,0,0.08)] backdrop-blur transition-all duration-300 ease-out lg:hidden ${
          hidden && !menuOpen ? "pointer-events-none translate-y-full opacity-0" : "translate-y-0 opacity-100"
        }`}
        aria-label="Mobile navigation"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end gap-1">
          {nav.map(({ label, href, action, icon: Icon, main }) => {
            const active = href ? pathname === href : action === "menu" ? menuOpen : false;
            const className = `flex min-w-0 flex-col items-center justify-center gap-1 rounded-box px-1 py-1.5 text-[10px] font-medium transition ${
              main
                ? "relative -mt-7"
                : active ? "text-primary" : "text-base-content/55"
            }`;
            const content = (
              <>
                <span
                  className={`grid place-items-center ${
                    main
                      ? `size-13 rounded-full border-4 border-base-100 shadow-lg ${active ? "bg-primary text-primary-content" : "bg-base-content text-base-100"}`
                      : `size-8 rounded-box ${active ? "bg-primary/10 text-primary" : "bg-transparent"}`
                  }`}
                >
                  <Icon size={main ? 23 : 19} />
                </span>
                <span className={`max-w-full truncate ${main ? active ? "text-primary" : "text-base-content" : ""}`}>{label}</span>
              </>
            );
            if (action === "menu") {
              return (
                <button key={label} type="button" className={className} onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen}>
                  {content}
                </button>
              );
            }
            if (action === "signout") {
              return (
                <button key={label} type="button" className={className} onClick={onSignOut}>
                  {content}
                </button>
              );
            }
            return (
              <Link
                key={href}
                href={href ?? "/dashboard"}
                className={className}
              >
                {content}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

export function AppShell({ title, description, actions, children }: AppShellProps) {
  const shell = useContext(ShellHeaderContext);

  useEffect(() => {
    shell?.setHeader({ title, description, actions });
  }, [shell, title, description, actions]);

  return <>{children}</>;
}

export function TrustPanel() {
  return (
    <div className="rounded-box border border-base-300 bg-base-100 p-4">
      <div className="flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-box bg-success/15 text-success">
          <ShieldCheck size={20} />
        </div>
        <div>
          <p className="font-medium">Workspace Health</p>
          <p className="text-sm text-base-content/60">Security, sync, and automations are stable.</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-box bg-base-200 p-2">
          <p className="text-lg font-semibold">99.9%</p>
          <p className="text-xs text-base-content/55">SLA</p>
        </div>
        <div className="rounded-box bg-base-200 p-2">
          <p className="text-lg font-semibold">24</p>
          <p className="text-xs text-base-content/55">Agents</p>
        </div>
        <div className="rounded-box bg-base-200 p-2">
          <p className="text-lg font-semibold">0</p>
          <p className="text-xs text-base-content/55">Incidents</p>
        </div>
      </div>
    </div>
  );
}
