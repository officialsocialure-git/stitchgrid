"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HeaderBellIcon } from "./SupplierProfileIcons";
import { useNotifications, type AppNotification } from "@/hooks/useNotifications";

export function resolveSupplierNotificationRoute(item: AppNotification): string {
  const hay = `${item.title || ""} ${item.body || ""}`.toLowerCase();
  const rfqId = String(item.body || "").match(/rfq id:\s*([^\s.,]+)/i)?.[1];
  if (/message|chat/.test(hay)) return "/messages";
  if (/sample approved|ready to dispatch|dispatch|shipment|delivery address/.test(hay)) {
    return /sample approved/.test(hay) ? "/samples" : "/orders?stage=to-ship";
  }
  if (/quality inspection|qc/.test(hay)) return "/orders?stage=in-production";
  if (/sample/.test(hay)) return "/samples";
  if (/payment|payout|refund/.test(hay)) return "/payments";
  if (/quotation|quote|offer/.test(hay)) return "/quotations";
  if (/rfq|request/.test(hay)) return rfqId ? `/rfqs?rfqId=${encodeURIComponent(rfqId)}` : "/rfqs";
  if (/order|po\s*#?/.test(hay)) return "/orders";
  return "/dashboard";
}

export function SupplierConstantMobileHeader({
  unreadCount,
  onOpenNotifications,
}: {
  unreadCount?: number;
  onOpenNotifications?: () => void;
}) {
  const router = useRouter();
  const {
    notifications,
    unreadCount: liveUnreadCount,
    loading,
    markRead,
    clearAll,
  } = useNotifications();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const badgeCount = typeof unreadCount === "number" ? unreadCount : liveUnreadCount;

  const handleBellClick = () => {
    if (onOpenNotifications) {
      onOpenNotifications();
    } else {
      setDrawerOpen(true);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 flex h-[54px] w-full shrink-0 items-center justify-between border-b border-[#E9DCCB] bg-white px-4">
        <Link
          href="/dashboard"
          className="text-[20px] font-black tracking-tight leading-none select-none"
        >
          <span className="text-[#17181C]">STITCH</span>
          <span className="text-[#D68B0E]">GRID</span>
        </Link>

        <button
          type="button"
          onClick={handleBellClick}
          aria-label="Open notifications"
          className="relative flex h-10 w-10 items-center justify-center rounded-full active:opacity-70"
        >
          <HeaderBellIcon className="h-[24px] w-[24px]" />
          {badgeCount > 0 && (
            <span className="absolute right-[1px] top-[3px] flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-[1.5px] border-white bg-[#D68B0E] px-1 text-[10px] font-extrabold text-white">
              {badgeCount > 99 ? "99+" : badgeCount}
            </span>
          )}
        </button>
      </header>

      {/* Built-in fallback Notifications drawer when a screen relies on the self-contained header */}
      {!onOpenNotifications && drawerOpen && (
        <div className="fixed inset-0 z-[90] flex flex-col bg-[#FDFCF8] md:hidden">
          <div className="flex h-[54px] shrink-0 items-center justify-between border-b border-[#E9DCCB] bg-white px-4">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close notifications"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#17181C] active:bg-[#FDF6EA]"
              >
                <span className="material-symbols-outlined text-[21px]">arrow_back</span>
              </button>
              <span className="text-[17px] font-extrabold text-[#17181C]">Notifications</span>
            </div>
            <Link
              href="/dashboard"
              onClick={() => setDrawerOpen(false)}
              className="text-[16px] font-black tracking-tight leading-none select-none"
            >
              <span className="text-[#17181C]">STITCH</span>
              <span className="text-[#D68B0E]">GRID</span>
            </Link>
          </div>

          <div className="flex items-center justify-between border-b border-[#E9DCCB] bg-white px-4 py-2.5">
            <span className="text-[12px] font-semibold text-[#5C5852]">
              {liveUnreadCount} unread
            </span>
            {notifications.length > 0 && (
              <button
                type="button"
                disabled={clearing}
                onClick={async () => {
                  setClearing(true);
                  try {
                    await clearAll();
                  } finally {
                    setClearing(false);
                  }
                }}
                className="text-[12px] font-semibold text-[#D68B0E] disabled:opacity-50"
              >
                {clearing ? "Clearing..." : "Clear All"}
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3 pb-24 space-y-2.5">
            {loading ? (
              <div className="py-12 text-center text-[13px] text-[#6E685F]">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="rounded-2xl border border-[#E9DCCB] bg-white p-8 text-center">
                <span className="material-symbols-outlined text-[36px] text-[#D68B0E]">
                  notifications_none
                </span>
                <p className="mt-2 text-[14px] font-semibold text-[#17181C]">
                  No notifications yet
                </p>
                <p className="mt-1 text-[12px] text-[#6E685F]">
                  Order updates, buyer RFQs, sample approvals, and payouts appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const unread = !item.readAt;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (unread) void markRead(item.id);
                      setDrawerOpen(false);
                      router.push(resolveSupplierNotificationRoute(item));
                    }}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      unread
                        ? "border-[#D68B0E]/45 bg-[#FDF6EA]"
                        : "border-[#E9DCCB] bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-semibold text-[#17181C]">
                        {item.title || "Notification"}
                      </p>
                      {unread && (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#D68B0E]" />
                      )}
                    </div>
                    {item.body && (
                      <p className="mt-1 text-[12px] leading-relaxed text-[#5C5852]">
                        {item.body}
                      </p>
                    )}
                    <p className="mt-1.5 text-[11px] text-[#6E685F]">
                      {new Date(item.createdAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </>
  );
}
