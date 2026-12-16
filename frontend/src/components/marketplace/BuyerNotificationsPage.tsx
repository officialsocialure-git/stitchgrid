"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/services/api";
import { useNotifications, type AppNotification } from "@/hooks/useNotifications";
import { isMobileWebViewport, readBuyerAuthScope } from "@/services/buyerCheckout.service";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";

function formatNotificationDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" }).replace(",", ",");
}

function getNotificationTarget(item: AppNotification) {
  const title = String(item.title || "").toLowerCase();
  const body = String(item.body || "");
  const poNumber = body.match(/PO\s*#?\s*([A-Za-z0-9-]+)/i)?.[1];
  const orderId = body.match(/Order ID:\s*([^\s.]+)/i)?.[1];
  const rfqId = body.match(/RFQ ID:\s*([^\s.]+)/i)?.[1];
  const quotationId = body.match(/Quotation ID:\s*([^\s.]+)/i)?.[1];
  const params = new URLSearchParams();
  if (poNumber) params.set("poNumber", poNumber);
  if (orderId) params.set("orderId", orderId);

  if (/sample/i.test(title)) return "/samples" + (params.size ? `?${params.toString()}` : "");
  if (/payment|refund/i.test(title)) return "/payments" + (params.size ? `?${params.toString()}` : "");
  if (/qc report|quality inspection|dispatch|shipment|delivery address/i.test(title)) return "/orders" + (params.size ? `?${params.toString()}` : "");
  if (/new supplier quotation received/i.test(title) && rfqId) {
    params.set("rfqId", rfqId);
    if (quotationId) params.set("quotationId", quotationId);
    return "/quotations?" + params.toString();
  }
  if (/quotation|offer/i.test(title)) return "/quotations" + (params.size ? `?${params.toString()}` : "");
  if (/rfq|request/i.test(title)) return "/rfqs" + (params.size ? `?${params.toString()}` : "");
  return "/orders" + (params.size ? `?${params.toString()}` : "");
}

function BellIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /></svg>;
}

function CheckAllIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 12 4 4L17 6M9 16l2 2 10-10" /></svg>;
}

function TrashIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" /></svg>;
}

function FileIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h5M9 13h6M9 17h6" /></svg>;
}

function ArrowIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
}

export default function BuyerNotificationsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const guestMode = searchParams.get("guest") === "1";

  useEffect(() => {
    if (!isMobileWebViewport()) return;
    const scope = readBuyerAuthScope();
    if (!scope.isAuthenticated || !scope.isBuyer) {
      router.replace(`/login?redirect=${encodeURIComponent("/buyer/notifications")}`);
    }
  }, [router]);

  const { notifications, unreadCount, loading, refresh, markRead, clearAll } = useNotifications();
  const [busy, setBusy] = useState<"read" | "clear" | "">("");
  const [error, setError] = useState("");


  const handleMarkAllRead = async () => {
    if (!unreadCount || busy) return;
    setBusy("read");
    setError("");
    try {
      await api.patch("/notifications/read-all", {});
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to mark notifications as read.");
    } finally {
      setBusy("");
    }
  };

  const handleClearAll = async () => {
    if (!notifications.length || busy) return;
    if (!window.confirm("Clear all notifications? All your notifications will be permanently deleted. This action cannot be undone.")) return;
    setBusy("clear");
    setError("");
    try {
      await clearAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to clear notifications.");
    } finally {
      setBusy("");
    }
  };

  const openNotification = useCallback(async (item: AppNotification) => {
    try {
      if (!item.readAt) await markRead(item.id);
      router.push(getNotificationTarget(item));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to open this notification.");
    }
  }, [markRead, router]);

  return (
    <div className="sg-notifications-viewport">
      <main className="sg-notifications-shell">
        <BuyerMobileHeader fullWidth guestMode={guestMode} />
        <section className="sg-notifications-content">
          <h1>Your Updates</h1>
          <p className="sg-notifications-subtitle">Order, sample and supplier activity from STITCHGRID.</p>

          {notifications.length > 0 && (
            <div className="sg-notifications-actions">
              <button type="button" className="sg-notifications-mark" onClick={() => void handleMarkAllRead()} disabled={!unreadCount || !!busy}>
                <CheckAllIcon />{busy === "read" ? "Marking..." : "Mark All Read"}
              </button>
              <button type="button" className="sg-notifications-clear" onClick={() => void handleClearAll()} disabled={!!busy}>
                <TrashIcon />{busy === "clear" ? "Clearing..." : "Clear All"}
              </button>
            </div>
          )}

          {error && <div className="sg-notifications-error" role="alert">{error}<button type="button" onClick={() => setError("")}>Dismiss</button></div>}

          {loading ? (
            <div className="sg-notifications-loading"><span /><span /><span /></div>
          ) : notifications.length ? (
            <div className="sg-notifications-list">
              {notifications.map((item) => {
                const title = String(item.title || "").toLowerCase();
                const quoteAction = /new supplier quotation received/i.test(title);
                const sampleAction = /sample approved/i.test(title);
                const samplePaymentAction = /sample payment received/i.test(title);
                const paymentAction = /payment|refund/i.test(title);
                const actionLabel = quoteAction ? "View" : sampleAction ? "View Sample" : samplePaymentAction ? "View Sample" : paymentAction ? "View Payment" : "";
                const actionIcon = quoteAction ? <FileIcon /> : sampleAction || samplePaymentAction ? <span className="material-symbols-outlined">checkroom</span> : <span className="material-symbols-outlined">account_balance_wallet</span>;
                const hasAction = Boolean(actionLabel);
                return (
                  <article className={`sg-notification-card ${item.readAt ? "" : "is-unread"}`} key={item.id}>
                    <div className="sg-notification-icon"><BellIcon /></div>
                    <button className="sg-notification-main" type="button" onClick={() => void openNotification(item)} aria-label={`Open notification: ${item.title}`}>
                      <span className="sg-notification-title">{item.title || "Platform Update"}{!item.readAt && <i className="sg-notification-unread-dot" />}</span>
                      {item.body && <span className="sg-notification-body">{item.body}</span>}
                      <span className="sg-notification-date">{formatNotificationDate(item.createdAt)}</span>
                    </button>
                    {hasAction ? (
                      <button type="button" className="sg-notification-view" onClick={() => void openNotification(item)}>
                        {actionIcon}<span>{actionLabel}</span><ArrowIcon />
                      </button>
                    ) : (
                      <button type="button" className="sg-notification-chevron" onClick={() => void openNotification(item)} aria-label="Open update">›</button>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="sg-notifications-empty">
              <span className="material-symbols-outlined">notifications_none</span>
              <h2>You’re all caught up</h2>
              <p>New updates will appear here.</p>
              <button type="button" onClick={() => void refresh()}>Refresh</button>
            </div>
          )}
        </section>
        <BuyerMobileBottomNav activeTab="profile" guestMode={guestMode} />
      </main>
    </div>
  );
}
