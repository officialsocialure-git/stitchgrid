"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { authService } from "@/services/auth.service";
import { useNotifications } from "@/hooks/useNotifications";
import {
  Bell, ChevronDown, FileText, Headset, Home, Layers3, LogOut, Menu, Package,
  Search, Settings, ShieldCheck, Users, Wallet, X, MoreHorizontal, Image as ImageIcon, Film, Trash2
} from "lucide-react";

const links = [
  { label: "Overview", href: "/admin", icon: Home },
  { label: "Users", href: "/admin/users", icon: Users },
  { label: "Verification", href: "/admin/verification", icon: ShieldCheck },
  { label: "Marketplace", href: "/admin/marketplace", icon: Layers3 },
  { label: "Trendy Collections", href: "/admin/trendy-collections", icon: ImageIcon },
  { label: "Supplier Reels", href: "/admin/supplier-reels", icon: Film },
  { label: "RFQs", href: "/admin/rfqs", icon: FileText },
  { label: "Orders", href: "/admin/orders", icon: Package },
  { label: "Payments", href: "/admin/payments", icon: Wallet },
  { label: "Support", href: "/admin/support", icon: Headset },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

function SidebarContent({ close }: { close?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col border-r border-[#E9DCCB] bg-white text-[#17181C]">
      {/* Brand Header */}
      <Link
        href="/admin"
        onClick={close}
        className="flex h-[80px] items-center border-b border-[#E9DCCB] px-5 transition-opacity hover:opacity-90"
      >
        <Image
          src="/stitchgrid-logo-dark.png"
          alt="STITCHGRID Admin"
          width={180}
          height={40}
          priority
          className="h-9 w-auto object-contain"
        />
      </Link>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3.5 py-6">
        {links.map(({ label, href, icon: Icon }) => {
          const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={close}
              className={`flex min-h-[46px] items-center gap-3.5 rounded-xl px-4 text-sm font-semibold transition ${
                active
                  ? "bg-[#F8E0C8] text-[#D68B0E] font-bold"
                  : "text-[#5C5852] hover:bg-[#FDFCF8] hover:text-[#17181C]"
              }`}
            >
              <Icon size={19} strokeWidth={active ? 2.4 : 2} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom Profile / Platform Administration Card */}
      <div className="border-t border-[#E9DCCB] p-3.5">
        <div className="flex items-center gap-3 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F8E0C8]">
            <Image
              src="/stitchgrid-symbol.png"
              alt="S"
              width={22}
              height={22}
              className="object-contain"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-[#17181C]">STITCHGRID Admin</p>
            <p className="truncate text-[11px] text-[#5C5852]">Platform Administration</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, membership, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [clearingNotifications, setClearingNotifications] = useState(false);

  const handleLogout = () => {
    authService.logout();
    router.replace("/login");
  };
  const { notifications, unreadCount, markRead, clearAll } = useNotifications();

  useEffect(() => {
    if (!loading && (!user || membership?.role !== "ADMIN")) router.replace("/dashboard");
  }, [loading, user, membership?.role, router]);

  if (loading || !user || membership?.role !== "ADMIN") {
    return (
      <div className="admin-shell grid min-h-screen place-items-center bg-[#FDFCF8] text-sm text-slate-500">
        Checking administrator access…
      </div>
    );
  }

  return (
    <div className="admin-shell min-h-screen bg-[#FDFCF8] text-[#17181C] md:flex">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col md:flex">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[70] md:hidden">
          <button
            aria-label="Close navigation"
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex h-full w-[260px] max-w-[85vw] flex-col shadow-2xl">
            <div className="absolute right-2 top-3 z-10">
              <button
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>
            <SidebarContent close={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="min-w-0 flex-1 flex flex-col">
        {/* Sticky Topbar */}
        <header className="sticky top-0 z-40 flex min-h-[68px] flex-wrap items-center gap-3 border-b border-[#E9DCCB] bg-white px-3 py-3 shadow-none sm:h-[72px] sm:flex-nowrap sm:px-6 sm:py-0 lg:px-8">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            className="rounded-xl border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 md:hidden"
          >
            <Menu size={20} />
          </button>

          {/* Desktop search; mobile uses a compact expandable search control. */}
          <div className="relative hidden w-full max-w-[560px] sm:block">
            <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && search.trim()) router.push(`/admin/users?q=${encodeURIComponent(search.trim())}`);
              }}
              placeholder="Search suppliers, buyers, RFQs..."
              aria-label="Search suppliers, buyers and RFQs"
              className="h-10 w-full rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] pl-11 pr-4 text-sm text-[#17181C] outline-none transition focus:border-[#D68B0E] focus:bg-white focus:ring-2 focus:ring-[#D68B0E]/10"
            />
          </div>
          <Link href="/admin" className="flex min-w-0 flex-1 items-center gap-2 sm:hidden" aria-label="STITCHGRID Admin home">
            <Image src="/stitchgrid-symbol.png" alt="" width={30} height={30} className="h-8 w-8 object-contain" />
            <span className="truncate text-[15px] font-bold tracking-tight text-[#17181C]">STITCHGRID</span>
          </Link>

          {/* Right Action Icons & Profile */}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-4">
            <button type="button" aria-label={mobileSearchOpen ? "Close search" : "Open search"} aria-expanded={mobileSearchOpen} onClick={() => setMobileSearchOpen((open) => !open)} className="grid h-10 w-10 place-items-center rounded-full text-slate-600 transition hover:bg-slate-100 sm:hidden">
              {mobileSearchOpen ? <X size={20} /> : <Search size={20} />}
            </button>
            {/* Notification Bell */}
            <div className="relative">
              <button
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((v) => !v)}
                className="relative grid h-10 w-10 place-items-center rounded-full text-slate-600 hover:bg-slate-100 transition"
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute 1 right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#D68B0E] px-1 text-[9px] font-bold text-white shadow-xs">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="fixed inset-x-3 top-[76px] z-[60] mx-auto flex max-h-[min(72dvh,560px)] w-auto max-w-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_55px_rgba(15,23,42,0.18)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:mx-0 sm:max-h-[min(70vh,560px)] sm:w-[380px]">
                  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">Notifications</p>
                      <p className="mt-0.5 text-xs text-slate-500">{unreadCount} unread · {notifications.length} total</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!notifications.length || clearingNotifications) return;
                        if (!window.confirm("Clear all notifications? This cannot be undone.")) return;
                        setClearingNotifications(true);
                        try {
                          await clearAll();
                        } catch (error) {
                          console.error("Failed to clear notifications:", error);
                        } finally {
                          setClearingNotifications(false);
                        }
                      }}
                      disabled={!notifications.length || clearingNotifications}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 size={14} />
                      {clearingNotifications ? "Clearing…" : "Clear all"}
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    {notifications.length ? (
                      notifications.slice(0, 12).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={async () => {
                            try {
                              if (!item.readAt) await markRead(item.id);
                            } catch (error) {
                              console.error("Failed to mark notification as read:", error);
                            } finally {
                              setNotificationsOpen(false);
                              router.push("/admin/support");
                            }
                          }}
                          className={`block w-full border-b border-slate-100 px-4 py-3.5 text-left transition hover:bg-slate-50 sm:px-5 ${item.readAt ? "bg-white" : "bg-[#FDFCF8]"}`}
                        >
                          <span className="flex min-w-0 items-start gap-2.5">
                            {!item.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#D68B0E]" />}
                            <span className="min-w-0 flex-1 break-words text-sm font-semibold leading-5 text-slate-900 [overflow-wrap:anywhere]">{item.title}</span>
                          </span>
                          <span className="mt-1.5 block break-words text-xs leading-5 text-slate-600 [overflow-wrap:anywhere]">{item.body}</span>
                          <span className="mt-2 block text-[10px] font-medium text-slate-400">
                            {new Date(item.createdAt).toLocaleString()}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="grid min-h-36 place-items-center px-6 py-8 text-center">
                        <div>
                          <Bell size={24} className="mx-auto mb-2 text-slate-300" />
                          <p className="text-sm font-semibold text-slate-700">You’re all caught up</p>
                          <p className="mt-1 text-xs text-slate-500">New platform updates will appear here.</p>
                        </div>
                      </div>
                    )}
                  </div>
                  {notifications.length > 12 && (
                    <p className="shrink-0 border-t border-slate-100 px-4 py-2 text-center text-[11px] text-slate-500">
                      Showing the latest 12 of {notifications.length} notifications
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="Open admin profile menu"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen((open) => !open)}
                className="flex items-center gap-2.5 rounded-xl p-1 text-left transition hover:bg-slate-50 focus:outline-none"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F8E0C8] text-sm font-bold text-[#D68B0E]">
                  {(user.fullName || "Admin").slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden leading-tight sm:block">
                  <span className="block max-w-[120px] truncate text-sm font-bold text-slate-900">
                    {user.fullName || "Admin"}
                  </span>
                  <span className="block text-[11px] text-slate-400">Admin</span>
                </span>
                <ChevronDown
                  size={15}
                  className={`hidden text-slate-400 transition-transform sm:block ${
                    profileMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <>
                  <button
                    aria-label="Close profile menu"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setProfileMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-50 mt-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
                  >
                    <div className="border-b border-slate-100 px-3 py-2.5">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {user.fullName || "Admin"}
                      </p>
                      <p className="text-xs text-slate-500">{user.email || "Administrator"}</p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleLogout();
                      }}
                      className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
                    >
                      <LogOut size={17} />
                      Logout
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
          {mobileSearchOpen && (
            <div className="relative order-last basis-full sm:hidden">
              <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && search.trim()) {
                    router.push(`/admin/users?q=${encodeURIComponent(search.trim())}`);
                    setMobileSearchOpen(false);
                  }
                }}
                placeholder="Search suppliers, buyers, RFQs..."
                aria-label="Search suppliers, buyers and RFQs"
                className="h-11 w-full rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] pl-10 pr-3 text-sm text-[#17181C] outline-none focus:border-[#D68B0E] focus:bg-white"
              />
            </div>
          )}
        </header>

        {/* Content View */}
        <main className="mx-auto w-full max-w-[1600px] min-w-0 px-3 pb-28 pt-4 sm:p-6 sm:pb-6 lg:p-8">{children}</main>

        {/* Admin-only mobile primary navigation */}
        <nav aria-label="Admin primary navigation" className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-5 rounded-2xl border border-[#E9DCCB] bg-white/95 p-2 shadow-[0_8px_30px_rgba(23, 24, 28,0.10)] backdrop-blur-sm md:hidden" style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))" }}>
          {[
            { label: "Dashboard", href: "/admin", icon: Home },
            { label: "Users", href: "/admin/users", icon: Users },
            { label: "RFQs", href: "/admin/rfqs", icon: FileText },
            { label: "Orders", href: "/admin/orders", icon: Package },
          ].map(({ label, href, icon: Icon }) => {
            const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold transition ${active ? "bg-[#F8E0C8] text-[#D68B0E]" : "text-[#5C5852] hover:bg-[#FDFCF8]"}`}>
                <Icon size={21} strokeWidth={active ? 2.4 : 2} />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
          <button type="button" aria-label="Open more admin sections" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-[10px] font-semibold transition ${mobileOpen || ["/admin/verification", "/admin/marketplace", "/admin/payments", "/admin/support", "/admin/settings"].some((path) => pathname.startsWith(path)) ? "bg-[#F8E0C8] text-[#D68B0E]" : "text-[#5C5852] hover:bg-[#FDFCF8]"}`}>
            <MoreHorizontal size={21} />
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
