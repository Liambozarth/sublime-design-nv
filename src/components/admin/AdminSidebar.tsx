"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  Camera,
  ChevronDown,
  ClipboardCheck,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Layers,
  LogOut,
  Map as MapIcon,
  Menu,
  Newspaper,
  Settings,
  Share2,
  User,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/admin/_actions";
import InstallAppButton from "@/components/admin/InstallAppButton";

// Sprint 21.35 — Primary: Dashboard, Leads, Projects, Inbox.
// "Inbox" is the combined tabbed page that replaces the four separate
// review/intake/media inboxes.
const PRIMARY_LINKS = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/leads", label: "Leads", icon: FileText },
  { href: "/admin/projects-by-category", label: "Projects", icon: FolderOpen },
  { href: "/admin/inbox", label: "Inbox", icon: ClipboardCheck, badgeKind: "inboxTotal" as const },
] as const;

type MoreLink = {
  href: string;
  label: string;
  icon: React.ElementType;
  badgeKind?: "pendingReview" | "pendingClientReview" | "inboxTotal" | "pendingBlog";
};

const MORE_LINKS: ReadonlyArray<MoreLink> = [
  { href: "/admin/blog", label: "Blog", icon: Newspaper, badgeKind: "pendingBlog" },
  { href: "/admin/materials", label: "Materials", icon: Layers },
  { href: "/admin/map", label: "Photo Map", icon: MapIcon },
  { href: "/admin/social", label: "Social Queue", icon: Share2 },
  // Settings cluster — moved here per Brandon's request to consolidate.
  { href: "/admin/settings", label: "Settings", icon: Settings },
  { href: "/admin/profile", label: "Profile", icon: User },
  { href: "/admin/site-health", label: "Site Health", icon: Activity },
  { href: "/admin/shooting-checklist", label: "Shooting Checklist", icon: Camera },
];

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  badge,
  onClick,
  compact,
}: {
  href: string;
  label: string;
  icon: React.ElementType;
  active: boolean;
  badge?: number;
  onClick?: () => void;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={`flex items-center gap-3 rounded-lg px-3 ${
        compact ? "py-1.5 text-[13px]" : "py-2.5 text-sm"
      } font-ui transition-colors ${
        active
          ? "bg-gray-100 text-gray-900"
          : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
      }`}
    >
      <Icon className={`h-4 w-4 flex-shrink-0 ${active ? "text-gray-700" : "text-gray-400"}`} />
      <span>{label}</span>
      {badge && badge > 0 ? (
        <span className="ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red px-1.5 font-ui text-[11px] font-bold text-white">
          {badge}
        </span>
      ) : active ? (
        <span className="ml-auto h-1.5 w-1.5 rounded-full bg-red" />
      ) : null}
    </Link>
  );
}

export default function AdminSidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingClientReviewCount, setPendingClientReviewCount] = useState(0);
  const [pendingBlogCount, setPendingBlogCount] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);

  // Pending review count for the sidebar badge; refreshes on approve/reject events.
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const res = await fetch("/api/admin/review-queue?count=1");
        const data = (await res.json()) as { pendingCount?: number };
        if (active && typeof data.pendingCount === "number") setPendingCount(data.pendingCount);
      } catch {
        /* ignore */
      }
      try {
        const res = await fetch("/api/admin/client-reviews/count");
        const data = (await res.json()) as { pendingCount?: number };
        if (active && typeof data.pendingCount === "number")
          setPendingClientReviewCount(data.pendingCount);
      } catch {
        /* ignore */
      }
      try {
        const res = await fetch("/api/admin/blog/pending-count");
        const data = (await res.json()) as { pendingCount?: number };
        if (active && typeof data.pendingCount === "number")
          setPendingBlogCount(data.pendingCount);
      } catch {
        /* ignore */
      }
    }
    refresh();
    window.addEventListener("admin-review-updated", refresh);
    window.addEventListener("admin-assets-refresh", refresh);
    return () => {
      active = false;
      window.removeEventListener("admin-review-updated", refresh);
      window.removeEventListener("admin-assets-refresh", refresh);
    };
  }, []);

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  // Auto-open More if the current page is one of its links
  const currentIsInMore = MORE_LINKS.some((l) => isActive(l.href));
  useEffect(() => {
    if (currentIsInMore) setMoreOpen(true);
  }, [currentIsInMore]);

  function badgeFor(link: MoreLink): number | undefined {
    if (link.badgeKind === "pendingReview") return pendingCount;
    if (link.badgeKind === "pendingClientReview") return pendingClientReviewCount;
    if (link.badgeKind === "pendingBlog") return pendingBlogCount;
    return undefined;
  }

  const combinedPending = pendingCount + pendingClientReviewCount;

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex items-center gap-3 border-b border-gray-200 px-4 py-5">
        <Link href="/admin" onClick={() => setMobileOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo-dark.png"
            alt="Sublime Design NV"
            className="h-8 w-auto"
            onError={(e) => {
              const img = e.target as HTMLImageElement;
              img.src = "/images/logo-light.png";
              img.onerror = () => { img.style.display = "none"; };
            }}
          />
        </Link>
      </div>

      {/* Primary nav */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <div className="space-y-0.5">
          {PRIMARY_LINKS.map((link) => (
            <NavLink
              key={link.href}
              href={link.href}
              label={link.label}
              icon={link.icon}
              active={isActive(link.href, "exact" in link ? link.exact : undefined)}
              badge={
                "badgeKind" in link && link.badgeKind === "inboxTotal"
                  ? combinedPending
                  : undefined
              }
              onClick={() => setMobileOpen(false)}
            />
          ))}
        </div>

        {/* "More" disclosure — everything secondary lives here */}
        <div className="mt-6 border-t border-gray-100 pt-3">
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 font-ui text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-400 transition-colors hover:text-gray-700"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${moreOpen ? "" : "-rotate-90"}`}
            />
            <span>More</span>
          </button>
          {moreOpen ? (
            <div className="mt-1 space-y-0.5">
              {MORE_LINKS.map((link) => (
                <NavLink
                  key={link.href}
                  href={link.href}
                  label={link.label}
                  icon={link.icon}
                  active={isActive(link.href)}
                  badge={badgeFor(link)}
                  compact
                  onClick={() => setMobileOpen(false)}
                />
              ))}
              <InstallAppButton onNavigate={() => setMobileOpen(false)} />
            </div>
          ) : null}
        </div>
      </nav>

      {/* Footer with logout */}
      <div className="border-t border-gray-200 px-3 py-3">
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 font-ui text-sm text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700"
          >
            <LogOut className="h-4 w-4 flex-shrink-0 text-gray-400" />
            <span>Log out</span>
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile hamburger */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="fixed left-4 top-4 z-50 flex h-9 w-9 items-center justify-center rounded-lg bg-gray-800 text-white shadow-lg md:hidden"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile drawer */}
      <div
        className={`fixed left-0 top-0 z-50 h-full w-60 bg-white shadow-2xl transition-transform duration-200 md:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="absolute right-3 top-3 rounded-lg p-1.5 text-gray-400 hover:text-gray-700"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
        {sidebarContent}
      </div>

      {/* Desktop sidebar */}
      <div className="fixed left-0 top-0 hidden h-full w-60 flex-col border-r border-gray-200 bg-white md:flex">
        {sidebarContent}
      </div>
    </>
  );
}
