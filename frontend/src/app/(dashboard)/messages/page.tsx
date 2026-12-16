"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/common/Button";
import { marketplaceService } from "@/services/marketplace.service";
import { resolveMediaUrl } from "@/components/marketplace/homeConfig";
import { useRealtimeSync } from "@/hooks/useRealtimeSync";
import { realtime } from "@/services/realtime.service";

interface LinkedOrderMeta {
  id: string;
  poNumber: string;
  status: string;
  item: string;
}

interface LinkedRfqMeta {
  id: string;
  title: string;
  status: string;
  targetQuantity?: number;
  sampleImageUrl?: string | null;
}

interface ConvItem {
  id: string;
  buyerOrgId: string;
  supplierOrgId: string;
  otherOrgId: string;
  name: string;
  city: string | null;
  verified: boolean;
  logoUrl: string | null;
  lastMsg: string;
  rawDate: string;
  time: string;
  unread: number;
  linkedOrder: LinkedOrderMeta | null;
  linkedSamplesCount: number;
}

interface MessageItem {
  id: string;
  senderUserId: string;
  senderName: string;
  body: string;
  createdAt: string;
  time: string;
  isMe: boolean;
}

interface ParsedAttachment {
  filename: string;
  url: string;
  sizeLabel: string;
  isImage: boolean;
  caption?: string;
}

const QUICK_EMOJIS = ["👍", "🙏", "✅", "📦", "🧵", "📄", "👌", "🤝"];

function getInitials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "SG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatConvTime(dateStr?: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatDayGroupLabel(dateStr?: string): string {
  if (!dateStr) return "Today";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "Today";
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatStatusLabel(status?: string): string {
  if (!status) return "Active";
  return status
    .toLowerCase()
    .split("_")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "File";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseAttachmentFromBody(body: string): ParsedAttachment | null {
  const trimmed = String(body || "").trim();
  // Format: [attachment:filename|url|sizeLabel] optional caption
  const bracketMatch = trimmed.match(/^\[attachment:([^|\]]+)\|([^|\]]+)\|([^\]]*)\](?:\n([\s\S]*))?$/i);
  if (bracketMatch) {
    const filename = bracketMatch[1].trim();
    const url = resolveMediaUrl(bracketMatch[2].trim());
    const sizeLabel = bracketMatch[3].trim() || "File";
    const caption = bracketMatch[4]?.trim();
    const isImage = /\.(png|jpe?g|webp|gif)$/i.test(filename) || /\.(png|jpe?g|webp|gif)$/i.test(url);
    return { filename, url, sizeLabel, isImage, caption };
  }

  // Fallback for direct uploaded URL lines ("Attachment: filename\n/uploads/...")
  const legacyMatch = trimmed.match(/^Attachment:\s*(.+)\n((?:https?:\/\/|\/uploads\/)\S+)$/i);
  if (legacyMatch) {
    const filename = legacyMatch[1].trim();
    const url = resolveMediaUrl(legacyMatch[2].trim());
    const isImage = /\.(png|jpe?g|webp|gif)$/i.test(filename) || /\.(png|jpe?g|webp|gif)$/i.test(url);
    return { filename, url, sizeLabel: isImage ? "Image" : "Document", isImage };
  }

  return null;
}

function formatPreviewSnippet(rawBody?: string): string {
  if (!rawBody) return "Start a conversation...";
  const attachment = parseAttachmentFromBody(rawBody);
  if (attachment) return `📎 ${attachment.filename}`;
  return rawBody;
}

function MessagesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedConvId = searchParams.get("conversationId") || "";

  const { user, membership } = useAuth();
  const isSupplier = membership?.role === "SUPPLIER";

  const [conversations, setConversations] = useState<ConvItem[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>("");
  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [messageText, setMessageText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loadingConv, setLoadingConv] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [linkedRfqsByOrg, setLinkedRfqsByOrg] = useState<Record<string, LinkedRfqMeta>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const desktopThreadEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      setLoadingConv(true);
      const data = await marketplaceService.listConversations();
      if (Array.isArray(data) && data.length > 0) {
        const mapped: ConvItem[] = data.map((c: any) => {
          const otherOrg = c.otherOrganization || (isSupplier ? c.buyer : c.supplier) || {};
          const latestMsg = c.messages?.[0];
          const rawDate = latestMsg?.createdAt || c.createdAt || "";
          return {
            id: c.id,
            buyerOrgId: c.buyerOrgId,
            supplierOrgId: c.supplierOrgId,
            otherOrgId: otherOrg.id || (isSupplier ? c.buyerOrgId : c.supplierOrgId) || "",
            name:
              otherOrg.name ||
              (isSupplier ? c.buyer?.name || "Buyer Partner" : c.supplier?.name || "Manufacturing Partner"),
            city: otherOrg.city || null,
            verified: otherOrg.verificationStatus === "APPROVED",
            logoUrl: otherOrg.logoUrl || null,
            lastMsg: formatPreviewSnippet(latestMsg?.body),
            rawDate,
            time: formatConvTime(rawDate) || "Live",
            unread: Number(c.unreadCount) || 0,
            linkedOrder: c.linkedOrder || null,
            linkedSamplesCount: Number(c.linkedSamplesCount) || 0,
          };
        });
        setConversations(mapped);
        setActiveChatId((current) => {
          if (requestedConvId && mapped.some((conv) => conv.id === requestedConvId)) {
            if (typeof window !== "undefined" && window.innerWidth < 768) {
              setIsMobileChatOpen(true);
            }
            return requestedConvId;
          }
          if (current && mapped.some((conv) => conv.id === current)) {
            return current;
          }
          return mapped[0].id;
        });
      } else {
        setConversations([]);
        setActiveChatId("");
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
      setConversations([]);
      setActiveChatId("");
    } finally {
      setLoadingConv(false);
    }
  }, [isSupplier, requestedConvId]);

  const loadLinkedRfqs = useCallback(async () => {
    if (!membership?.organizationId) return;
    try {
      const rfqs = await marketplaceService.listMyRfqs(membership.organizationId);
      if (!Array.isArray(rfqs)) return;
      const byOrg: Record<string, LinkedRfqMeta> = {};
      for (const rfq of rfqs as any[]) {
        const quotes = Array.isArray(rfq.quotations) ? rfq.quotations : [];
        const invitations = Array.isArray(rfq.invitations) ? rfq.invitations : [];
        const relatedOrgIds = new Set<string>();
        if (rfq.buyerOrgId) relatedOrgIds.add(String(rfq.buyerOrgId));
        quotes.forEach((q: any) => {
          if (q?.supplierOrgId) relatedOrgIds.add(String(q.supplierOrgId));
        });
        invitations.forEach((inv: any) => {
          if (inv?.supplierOrgId) relatedOrgIds.add(String(inv.supplierOrgId));
        });
        const meta: LinkedRfqMeta = {
          id: rfq.id,
          title: rfq.title,
          status: quotes.length > 0 ? "Quotation Received" : formatStatusLabel(rfq.status),
          targetQuantity: rfq.targetQuantity,
          sampleImageUrl: rfq.sampleImageUrl || null,
        };
        relatedOrgIds.forEach((orgId) => {
          if (orgId !== membership.organizationId && !byOrg[orgId]) {
            byOrg[orgId] = meta;
          }
        });
      }
      setLinkedRfqsByOrg(byOrg);
    } catch {
      // ignore optional RFQ banner lookup error
    }
  }, [membership?.organizationId]);

  const loadMessages = useCallback(
    async (convId: string) => {
      if (!convId) {
        setMessages([]);
        return;
      }
      try {
        setLoadingThread(true);
        const data = await marketplaceService.getConversationMessages(convId);
        if (Array.isArray(data) && data.length > 0) {
          const mapped: MessageItem[] = data.map((m: any) => {
            const isMe = m.senderUserId === user?.id;
            return {
              id: m.id,
              senderUserId: m.senderUserId,
              senderName: isMe ? "You" : m.sender?.fullName || "Partner",
              body: m.body,
              createdAt: m.createdAt,
              time: new Date(m.createdAt).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              }),
              isMe,
            };
          });
          setMessages(mapped);
          // Clear unread badge on the active conversation once fetched/marked read
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, unread: 0 } : c))
          );
        } else {
          setMessages([]);
        }
      } catch (err) {
        console.error("Failed to load messages:", err);
        setMessages([]);
      } finally {
        setLoadingThread(false);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    loadConversations();
    loadLinkedRfqs();
  }, [loadConversations, loadLinkedRfqs]);

  useRealtimeSync({
    topics: ["order:updated", "sample:created", "sample:updated"],
    onSync: () => {
      loadConversations();
    },
    pollIntervalMs: 45000,
  });

  useEffect(() => {
    const unsubscribe = realtime.subscribe("message:new", (payload: any) => {
      const msg = payload?.data ?? payload;
      if (!msg?.id || !msg?.conversationId) {
        void loadConversations();
        return;
      }
      const isActive = msg.conversationId === activeChatId;
      const isMe = msg.senderUserId === user?.id;
      const formattedTime = new Date(msg.createdAt || Date.now()).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });

      if (isActive) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          const withoutOptimistic = isMe
            ? prev.filter((m) => !(m.id.startsWith("temp_") && m.body === msg.body))
            : prev;
          return [
            ...withoutOptimistic,
            {
              id: msg.id,
              senderUserId: msg.senderUserId,
              senderName: isMe ? "You" : msg.sender?.fullName || "Partner",
              body: msg.body,
              createdAt: msg.createdAt || new Date().toISOString(),
              time: formattedTime,
              isMe,
            },
          ];
        });
      }

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === msg.conversationId);
        if (!exists) {
          void loadConversations();
          return prev;
        }
        return prev.map((c) =>
          c.id === msg.conversationId
            ? {
                ...c,
                lastMsg: formatPreviewSnippet(msg.body),
                rawDate: msg.createdAt || c.rawDate,
                time: "Just now",
                unread: isActive || isMe ? 0 : c.unread + 1,
              }
            : c
        );
      });
    });
    return () => {
      unsubscribe();
    };
  }, [activeChatId, user?.id, loadConversations]);

  useEffect(() => {
    if (activeChatId) {
      loadMessages(activeChatId);
    } else {
      setMessages([]);
    }
  }, [activeChatId, loadMessages]);

  useEffect(() => {
    desktopThreadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, activeChatId]);

  useEffect(() => {
    if (!showHeaderMenu && !showEmojiPicker) return;
    const closePopovers = () => {
      setShowHeaderMenu(false);
      setShowEmojiPicker(false);
    };
    window.addEventListener("click", closePopovers);
    return () => window.removeEventListener("click", closePopovers);
  }, [showHeaderMenu, showEmojiPicker]);

  const sendRawBody = async (rawBody: string) => {
    if (!rawBody.trim() || !activeChatId) return;
    const tempId = `temp_${Date.now()}`;
    const nowIso = new Date().toISOString();
    const optimistic: MessageItem = {
      id: tempId,
      senderUserId: user?.id || "me",
      senderName: "You",
      body: rawBody,
      createdAt: nowIso,
      time: new Date(nowIso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
      isMe: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      setSending(true);
      const saved = await marketplaceService.sendMessage(activeChatId, rawBody) as any;
      if (saved?.id) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId
              ? {
                  ...m,
                  id: saved.id,
                  createdAt: saved.createdAt || m.createdAt,
                }
              : m
          )
        );
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeChatId
              ? {
                  ...c,
                  lastMsg: formatPreviewSnippet(rawBody),
                  rawDate: saved.createdAt || nowIso,
                  time: "Just now",
                  unread: 0,
                }
              : c
          )
        );
      } else {
        await loadMessages(activeChatId);
      }
    } catch (err) {
      console.error("Message send error:", err);
    } finally {
      setSending(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !activeChatId) return;
    const text = messageText.trim();
    setMessageText("");
    setShowEmojiPicker(false);
    await sendRawBody(text);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeChatId) return;
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("File exceeds 10 MB limit.");
      return;
    }
    setUploadError("");
    setUploadingFile(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });
      const uploaded = await marketplaceService.uploadFile(
        file.name,
        dataUrl,
        "chat_attachment"
      );
      const sizeText = formatBytes(uploaded.size || file.size);
      const attachmentBody = `[attachment:${uploaded.filename || file.name}|${uploaded.url}|${sizeText}]`;
      await sendRawBody(attachmentBody);
    } catch (err: any) {
      setUploadError(err?.message || "Failed to upload attachment.");
    } finally {
      setUploadingFile(false);
    }
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      const matchesUnread = !unreadOnly || c.unread > 0;
      const matchesSearch = !q || [c.name, c.city || "", c.lastMsg, c.linkedOrder?.poNumber || "", c.linkedOrder?.item || ""].join(" ").toLowerCase().includes(q);
      return matchesUnread && matchesSearch;
    });
  }, [conversations, searchQuery, unreadOnly]);

  const activeChat = conversations.find((c) => c.id === activeChatId);
  const matchedRfq = activeChat?.otherOrgId ? linkedRfqsByOrg[activeChat.otherOrgId] : undefined;

  const groupedMessages = useMemo(() => {
    const groups: { day: string; items: MessageItem[] }[] = [];
    for (const msg of messages) {
      const day = formatDayGroupLabel(msg.createdAt);
      const last = groups[groups.length - 1];
      if (last && last.day === day) {
        last.items.push(msg);
      } else {
        groups.push({ day, items: [msg] });
      }
    }
    return groups;
  }, [messages]);

  return (
    <>
      {/* ==================== DESKTOP VIEW (>= 1024px) — EXACT REFERENCE SPLIT PANE ==================== */}
      <div className="hidden lg:flex h-[calc(100dvh-7.25rem)] min-h-[580px] max-w-7xl mx-auto rounded-2xl bg-white border border-[#E9DCCB] shadow-sm overflow-hidden">
        {/* Left Sidebar: Conversations List */}
        <aside className="w-[340px] shrink-0 border-r border-[#E9DCCB] bg-white flex flex-col">
          <div className="px-5 pt-5 pb-3.5">
            <h2 className="text-[15px] font-extrabold text-[#17181C] tracking-tight">
              All Conversations ({conversations.length})
            </h2>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] px-3 py-2 focus-within:border-[#D68B0E]">
              <span className="material-symbols-outlined text-[18px] text-[#8F877D]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                className="w-full bg-transparent text-[13px] text-[#17181C] placeholder-[#8F877D] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="text-[#8F877D] hover:text-[#17181C]"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1">
            {loadingConv ? (
              <div className="space-y-2 px-2 py-3">
                {[1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="h-16 rounded-xl bg-[#FDFCF8] border border-[#E9DCCB]/60 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F8E0C8] text-[#B87409]">
                  <span className="material-symbols-outlined text-[24px]">chat_bubble_outline</span>
                </div>
                <p className="text-sm font-bold text-[#17181C]">
                  {searchQuery ? "No matching conversations" : "No conversations yet"}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#5C5852]">
                  {searchQuery
                    ? "Try a different partner name or keyword."
                    : "Conversations appear here once you message a partner or start an order."}
                </p>
                {!searchQuery && !isSupplier && (
                  <button
                    type="button"
                    onClick={() => router.push("/buyer/products")}
                    className="mt-4 rounded-lg bg-[#D68B0E] px-4 py-2 text-xs font-bold text-white hover:bg-[#B87409]"
                  >
                    Browse Suppliers
                  </button>
                )}
              </div>
            ) : (
              filteredConversations.map((c) => {
                const isSelected = activeChatId === c.id;
                const resolvedLogo = c.logoUrl ? resolveMediaUrl(c.logoUrl) : "";
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveChatId(c.id)}
                    className={`w-full rounded-xl px-3 py-3 text-left flex items-center gap-3 transition-colors ${
                      isSelected ? "bg-[#FFF4DF]" : "bg-white hover:bg-[#FDFCF8]"
                    }`}
                  >
                    <div className="h-11 w-11 shrink-0 rounded-full bg-[#F8E0C8] text-[#B87409] text-sm font-bold flex items-center justify-center overflow-hidden border border-[#E9DCCB]/60">
                      {resolvedLogo ? (
                        <img
                          src={resolvedLogo}
                          alt={c.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        getInitials(c.name)
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="text-[13.5px] font-bold text-[#17181C] truncate">
                            {c.name}
                          </span>
                          {c.verified && (
                            <span
                              className="material-symbols-outlined text-[15px] text-[#D68B0E] shrink-0"
                              style={{ fontVariationSettings: "'FILL' 1" }}
                              title="Verified Organization"
                            >
                              verified
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-[#6E685F] shrink-0">
                          {c.time}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2">
                        <p className="text-[12px] text-[#5C5852] truncate">{c.lastMsg}</p>
                        {c.unread > 0 && (
                          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#D68B0E] px-1.5 text-[11px] font-bold text-white shrink-0">
                            {c.unread > 99 ? "99+" : c.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Main Thread Workspace */}
        <section className="flex-1 min-w-0 flex flex-col bg-[#FDFCF8]">
          {activeChat ? (
            <>
              {/* Active Partner Header */}
              <header className="bg-white border-b border-[#E9DCCB] px-6 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-11 w-11 shrink-0 rounded-full bg-[#F8E0C8] text-[#B87409] text-sm font-bold flex items-center justify-center overflow-hidden border border-[#E9DCCB]/60">
                    {activeChat.logoUrl ? (
                      <img
                        src={resolveMediaUrl(activeChat.logoUrl)}
                        alt={activeChat.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(activeChat.name)
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-[15px] font-bold text-[#17181C] truncate">
                        {activeChat.name}
                      </h3>
                      {activeChat.verified && (
                        <span
                          className="material-symbols-outlined text-[16px] text-[#D68B0E] shrink-0"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                          title="Verified Organization"
                        >
                          verified
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#5C5852] truncate">
                      {isSupplier ? "Buyer Organization" : "Manufacturer"}
                      {activeChat.city ? ` · ${activeChat.city}` : ""}
                    </p>
                  </div>
                </div>

                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="Conversation options"
                    onClick={() => setShowHeaderMenu((prev) => !prev)}
                    className="h-9 w-9 rounded-full border border-[#E9DCCB] bg-white text-[#5C5852] hover:border-[#D68B0E] hover:text-[#17181C] flex items-center justify-center transition"
                  >
                    <span className="material-symbols-outlined text-[20px]">more_vert</span>
                  </button>

                  {showHeaderMenu && (
                    <div className="absolute right-0 top-11 z-30 w-52 rounded-xl border border-[#E9DCCB] bg-white p-1.5 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setShowHeaderMenu(false);
                          loadMessages(activeChat.id);
                        }}
                        className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#17181C] hover:bg-[#FFF4DF] flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-[16px] text-[#D68B0E]">
                          refresh
                        </span>
                        <span>Refresh Thread</span>
                      </button>
                      {activeChat.linkedOrder && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowHeaderMenu(false);
                            router.push("/orders");
                          }}
                          className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#17181C] hover:bg-[#FFF4DF] flex items-center gap-2"
                        >
                          <span className="material-symbols-outlined text-[16px] text-[#D68B0E]">
                            inventory_2
                          </span>
                          <span>View Linked Order</span>
                        </button>
                      )}
                      {matchedRfq && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowHeaderMenu(false);
                            router.push("/rfqs");
                          }}
                          className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#17181C] hover:bg-[#FFF4DF] flex items-center gap-2"
                        >
                          <span className="material-symbols-outlined text-[16px] text-[#D68B0E]">
                            request_quote
                          </span>
                          <span>View Linked RFQ</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </header>

              {/* Real Linked Order or RFQ Context Banner (Only shown when real linked data exists) */}
              {(activeChat.linkedOrder || matchedRfq) && (
                <div className="px-6 pt-4">
                  <div className="rounded-xl border border-[#E9DCCB] bg-white px-4 py-3 flex items-center justify-between gap-4 shadow-2xs">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-11 w-11 shrink-0 rounded-lg bg-[#F8E0C8] text-[#B87409] flex items-center justify-center overflow-hidden border border-[#E9DCCB]/70">
                        {matchedRfq?.sampleImageUrl ? (
                          <img
                            src={resolveMediaUrl(matchedRfq.sampleImageUrl)}
                            alt={matchedRfq.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[22px]">
                            {activeChat.linkedOrder ? "inventory_2" : "request_quote"}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold text-[#17181C] truncate">
                          {activeChat.linkedOrder
                            ? `Order: ${activeChat.linkedOrder.item}`
                            : `RFQ: ${matchedRfq?.title}`}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[#5C5852]">
                          <span>
                            {activeChat.linkedOrder
                              ? `PO Number: ${activeChat.linkedOrder.poNumber}`
                              : matchedRfq?.targetQuantity
                                ? `Target Qty: ${matchedRfq.targetQuantity}`
                                : "Active Sourcing Request"}
                          </span>
                          <span>·</span>
                          <span>Status:</span>
                          <span className="rounded-full bg-[#E8F6EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#008F55]">
                            {activeChat.linkedOrder
                              ? formatStatusLabel(activeChat.linkedOrder.status)
                              : matchedRfq?.status}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        router.push(activeChat.linkedOrder ? "/orders" : "/rfqs")
                      }
                      className="shrink-0 rounded-lg border border-[#E9DCCB] bg-[#FFF4DF] px-4 py-1.5 text-[12.5px] font-bold text-[#B87409] hover:bg-[#F8E0C8] hover:border-[#D68B0E] transition"
                    >
                      {activeChat.linkedOrder ? "View Order" : "View RFQ"}
                    </button>
                  </div>
                </div>
              )}

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                {loadingThread && messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#6E685F]">
                    Loading conversation history...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-[#5C5852]">
                    <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F8E0C8] text-[#B87409]">
                      <span className="material-symbols-outlined text-[28px]">forum</span>
                    </div>
                    <p className="text-sm font-bold text-[#17181C]">
                      Start messaging {activeChat.name}
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-[#6E685F]">
                      Discuss fabric specs, MOQ, sampling progress, or shipment timelines directly.
                    </p>
                  </div>
                ) : (
                  groupedMessages.map((group) => (
                    <div key={group.day} className="space-y-3">
                      <div className="flex justify-center">
                        <span className="rounded-full bg-[#F3EFE8] px-3.5 py-1 text-[11px] font-semibold text-[#5C5852]">
                          {group.day}
                        </span>
                      </div>

                      {group.items.map((m) => {
                        const attachment = parseAttachmentFromBody(m.body);
                        return (
                          <div
                            key={m.id}
                            className={`flex items-end gap-2.5 ${
                              m.isMe ? "justify-end" : "justify-start"
                            }`}
                          >
                            {!m.isMe && (
                              <div className="h-8 w-8 shrink-0 rounded-full bg-[#F8E0C8] text-[#B87409] text-[11px] font-bold flex items-center justify-center overflow-hidden">
                                {activeChat.logoUrl ? (
                                  <img
                                    src={resolveMediaUrl(activeChat.logoUrl)}
                                    alt={activeChat.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  getInitials(activeChat.name)
                                )}
                              </div>
                            )}

                            <div className={`max-w-[68%] flex flex-col ${m.isMe ? "items-end" : "items-start"}`}>
                              {attachment ? (
                                <div
                                  className={`rounded-2xl border p-3 shadow-2xs ${
                                    m.isMe
                                      ? "bg-[#F8E0C8] border-[#E9DCCB]"
                                      : "bg-white border-[#E9DCCB]"
                                  }`}
                                >
                                  <div className="flex items-center gap-3 min-w-[240px]">
                                    <div className="h-11 w-11 shrink-0 rounded-lg bg-[#FDFCF8] border border-[#E9DCCB] flex items-center justify-center overflow-hidden">
                                      {attachment.isImage ? (
                                        <img
                                          src={attachment.url}
                                          alt={attachment.filename}
                                          className="h-full w-full object-cover"
                                        />
                                      ) : (
                                        <span className="material-symbols-outlined text-[22px] text-[#D68B0E]">
                                          description
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="text-[13px] font-bold text-[#17181C] truncate">
                                        {attachment.filename}
                                      </p>
                                      <p className="text-[11px] text-[#5C5852]">
                                        {attachment.sizeLabel} · {attachment.isImage ? "Image" : "File"}
                                      </p>
                                    </div>
                                    <a
                                      href={attachment.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      download={attachment.filename}
                                      title="Download attachment"
                                      className="h-9 w-9 shrink-0 rounded-full bg-[#FFF4DF] text-[#B87409] hover:bg-[#D68B0E] hover:text-white flex items-center justify-center transition"
                                    >
                                      <span className="material-symbols-outlined text-[18px]">
                                        download
                                      </span>
                                    </a>
                                  </div>
                                  {attachment.caption && (
                                    <p className="mt-2 text-[13px] text-[#17181C]">
                                      {attachment.caption}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <div
                                  className={`rounded-2xl px-4 py-2.5 text-[13.5px] leading-relaxed shadow-2xs ${
                                    m.isMe
                                      ? "bg-[#F8E0C8] text-[#17181C] rounded-tr-sm"
                                      : "bg-white border border-[#E9DCCB]/90 text-[#17181C] rounded-tl-sm"
                                  }`}
                                >
                                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                                </div>
                              )}

                              <div className="mt-1 flex items-center gap-1 px-1 text-[11px] text-[#8F877D]">
                                <span>{m.time}</span>
                                {m.isMe && (
                                  <span className="material-symbols-outlined text-[14px] text-[#D68B0E]">
                                    done_all
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))
                )}
                <div ref={desktopThreadEndRef} />
              </div>

              {/* Error Bar if attachment fails */}
              {uploadError && (
                <div className="mx-6 mb-2 flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
                  <span>{uploadError}</span>
                  <button
                    type="button"
                    onClick={() => setUploadError("")}
                    className="font-bold underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Bottom Input Composer */}
              <form
                onSubmit={handleSendMessage}
                className="relative bg-white border-t border-[#E9DCCB] px-5 py-3 flex items-center gap-3"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv"
                  onChange={handleFileSelected}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={uploadingFile}
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach file or image"
                  aria-label="Attach file or image"
                  className="h-10 w-10 shrink-0 rounded-full text-[#5C5852] hover:bg-[#FFF4DF] hover:text-[#D68B0E] flex items-center justify-center transition disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[22px]">
                    {uploadingFile ? "hourglass_top" : "attach_file"}
                  </span>
                </button>

                <div className="relative flex-1 flex items-center rounded-full border border-[#E9DCCB] bg-[#FDFCF8] px-4 h-11 focus-within:border-[#D68B0E]">
                  <input
                    type="text"
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder="Type a message..."
                    className="w-full bg-transparent text-[13.5px] text-[#17181C] placeholder-[#8F877D] outline-none"
                  />

                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker((prev) => !prev)}
                      title="Insert quick emoji"
                      aria-label="Insert quick emoji"
                      className="h-8 w-8 rounded-full text-[#6E685F] hover:text-[#D68B0E] flex items-center justify-center transition"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        sentiment_satisfied
                      </span>
                    </button>

                    {showEmojiPicker && (
                      <div className="absolute bottom-11 right-0 z-30 flex items-center gap-1 rounded-xl border border-[#E9DCCB] bg-white p-1.5 shadow-lg">
                        {QUICK_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              setMessageText((prev) => `${prev}${emoji}`);
                              setShowEmojiPicker(false);
                            }}
                            className="h-8 w-8 rounded-lg hover:bg-[#FFF4DF] text-base flex items-center justify-center"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={sending || uploadingFile || !messageText.trim()}
                  aria-label="Send message"
                  title="Send message"
                  className="h-11 w-11 shrink-0 rounded-xl bg-[#D68B0E] text-white flex items-center justify-center shadow-xs hover:bg-[#B87409] active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[20px]">send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
              <div className="w-16 h-16 rounded-2xl bg-[#F8E0C8] text-[#B87409] flex items-center justify-center mb-3">
                <span className="material-symbols-outlined text-[32px]">chat</span>
              </div>
              <h3 className="font-bold text-base text-[#17181C]">No Conversation Selected</h3>
              <p className="text-xs text-[#5C5852] mt-1 max-w-xs">
                When an RFQ or purchase order is initiated, a dedicated direct messaging channel will appear here.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* ==================== MOBILE & TABLET VIEW (< 1024px) ==================== */}
      <div className="lg:hidden relative isolate h-[calc(100dvh-8rem)] min-h-0 max-w-7xl mx-auto flex rounded-2xl max-md:rounded-[16px] bg-surface-container-lowest max-md:bg-[#FDFCF8] border border-outline-variant/30 max-md:border-[#E9DCCB] shadow-sm overflow-hidden">
        {/* WhatsApp-style mobile inbox: list first, selected chat as a full-screen panel. */}
        <div
          className={`w-full md:w-80 border-r border-surface-container-high max-md:border-[#E9DCCB] flex-col shrink-0 ${
            isMobileChatOpen ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="shrink-0 px-4 pt-3.5 pb-3 max-md:border-0">
            <h1 className={membership?.role === "SUPPLIER" ? "mb-3 text-[18px] font-semibold tracking-tight text-[#17181C]" : "mb-5 text-[25px] font-extrabold tracking-tight text-[#17181C]"}>Chats</h1>
            <div className="flex items-center gap-2.5">
              <div className={`flex ${membership?.role === "SUPPLIER" ? "h-[44px]" : "h-[54px]"} min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#E9DCCB] bg-white px-4 shadow-sm`}>
                <span className={`material-symbols-outlined ${membership?.role === "SUPPLIER" ? "text-[18px]" : "text-[24px]"} text-[#6B7280]`}>search</span>
                <input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search chats, suppliers, orders..."
                  aria-label="Search chats, suppliers, orders"
                  className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[#17181C] outline-none placeholder:text-[#8A8F98]"
                />
                {!!searchQuery && <button type="button" aria-label="Clear search" onClick={() => setSearchQuery("")} className="text-[#6B7280]"><span className="material-symbols-outlined text-[18px]">close</span></button>}
              </div>
              <button
                type="button"
                aria-label="Toggle unread chats filter"
                aria-pressed={unreadOnly}
                onClick={() => setUnreadOnly(value => !value)}
                className={`flex ${membership?.role === "SUPPLIER" ? "h-[44px] w-[44px]" : "h-[54px] w-[54px]"} shrink-0 items-center justify-center rounded-full border border-[#E9DCCB] shadow-sm transition ${unreadOnly ? "bg-[#D68B0E] text-white" : "bg-white text-[#D68B0E]"}`}
              >
                <span className={`material-symbols-outlined ${membership?.role === "SUPPLIER" ? "text-[20px]" : "text-[25px]"}`}>tune</span>
              </button>
            </div>
            {unreadOnly && <p className="mt-2 pl-2 text-xs font-medium text-[#A96800]">Showing unread conversations only</p>}
          </div>

          <div className="flex-1 overflow-y-auto px-4 pb-5">
            {loadingConv ? (
              <div className="space-y-3 pt-1">{[1,2,3].map(n => <div key={n} className="h-[88px] animate-pulse rounded-[16px] bg-white" />)}</div>
            ) : filteredConversations.length === 0 ? (
              <div className="rounded-[16px] border border-dashed border-[#E9DCCB] bg-white px-5 py-10 text-center text-[12.5px] text-[#5C5852]">
                <span className="material-symbols-outlined mb-2 block text-[32px] text-[#D68B0E]">chat_bubble_outline</span>
                <p className="font-semibold text-[13.5px] text-[#17181C]">{conversations.length ? "No matching conversations" : "No active chats"}</p>
                <p className="mt-1 text-[12px]">{conversations.length ? "Try another search or turn off the unread filter." : "Your buyer conversations will appear here."}</p>
                {unreadOnly && <button type="button" onClick={() => setUnreadOnly(false)} className="mt-3 text-xs font-semibold text-[#D68B0E]">Show all chats</button>}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredConversations.map((c) => {
                  const category = c.linkedSamplesCount > 0 ? "Sample" : c.linkedOrder ? "Order" : "Inquiry";
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => { setActiveChatId(c.id); setIsMobileChatOpen(true); }}
                      className={
                        membership?.role === "SUPPLIER"
                          ? "flex min-h-[88px] w-full items-center gap-3 rounded-[16px] border border-[#E9DCCB] bg-white p-3 text-left shadow-[0_1px_3px_rgba(23,24,28,0.04)] transition active:scale-[0.99]"
                          : "flex min-h-[112px] w-full items-center gap-3 rounded-[24px] border border-[#E5E7EB] bg-white p-3.5 text-left shadow-[0_1px_3px_rgba(23,24,28,0.04)] transition active:scale-[0.99]"
                      }
                    >
                      <div className={membership?.role === "SUPPLIER" ? "h-16 w-16 shrink-0 overflow-hidden rounded-[10px] bg-[#F8E0C8]" : "h-[88px] w-[88px] shrink-0 overflow-hidden rounded-[18px] bg-[#F8E0C8]"}>
                        {c.logoUrl ? <img src={resolveMediaUrl(c.logoUrl)} alt="" className="h-full w-full object-cover" /> : <div className={membership?.role === "SUPPLIER" ? "flex h-full w-full items-center justify-center text-[20px] font-bold text-[#A96800]" : "flex h-full w-full items-center justify-center text-[26px] font-extrabold text-[#A96800]"}>{c.name.slice(0,1).toUpperCase()}</div>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className={membership?.role === "SUPPLIER" ? "truncate text-[13.5px] font-semibold text-[#17181C]" : "truncate text-[16px] font-extrabold text-[#17181C]"}>{c.name}</span>
                            {c.verified && <span className="material-symbols-outlined shrink-0 text-[15px] text-[#D68B0E]">verified</span>}
                          </div>
                          <span className="shrink-0 rounded-full bg-[#FDF6EA] border border-[#F8E0C8] px-2.5 py-0.5 text-[11px] font-medium text-[#D68B0E]">{category}</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-[12.5px] text-[#5C5852]">{c.lastMsg || (c.linkedOrder ? `Purchase Order ${c.linkedOrder.poNumber}` : "Start your conversation")}</p>
                          <span className="shrink-0 text-[11px] text-[#8F877D]">{c.time}</span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="truncate text-[11px] text-[#8A8F98]">{c.city || (c.linkedOrder?.poNumber ? `PO: ${c.linkedOrder.poNumber}` : "")}</span>
                          {c.unread > 0 && <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#008F55] px-2 text-[11px] font-semibold text-white">{c.unread > 99 ? "99+" : c.unread}</span>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Chat view opens full-screen on mobile after selecting a conversation. */}
        <div
          className={`min-w-0 flex-1 flex-col bg-surface-container-lowest max-md:bg-[#FDFCF8] ${
            isMobileChatOpen
              ? `fixed inset-x-0 ${membership?.role === "SUPPLIER" ? "max-md:top-[54px]" : ""} top-[64px] bottom-[calc(70px+env(safe-area-inset-bottom))] z-[60] flex min-h-0 w-full md:relative md:inset-auto md:z-auto md:h-auto md:w-auto`
              : "hidden md:flex"
          }`}
        >
          {activeChat ? (
            <>
              <div className="p-3 sm:p-4 max-md:px-4 max-md:py-2.5 border-b border-surface-container-high max-md:border-[#E9DCCB] max-md:bg-white flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => setIsMobileChatOpen(false)}
                    className="md:hidden h-10 w-10 -ml-2 shrink-0 rounded-full flex items-center justify-center text-primary max-md:text-[#17181C] hover:bg-primary-fixed"
                  >
                    <span className="material-symbols-outlined text-[20px]">arrow_back</span>
                  </button>
                  <div className="w-9 h-9 rounded-xl max-md:rounded-[10px] bg-primary-fixed max-md:bg-[#F8E0C8] text-primary max-md:text-[#B87409] font-bold flex items-center justify-center shrink-0">
                    {activeChat.name[0]}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-sans font-bold max-md:text-[14.5px] max-md:font-semibold text-sm text-on-surface max-md:text-[#17181C] truncate">
                      {activeChat.name}
                    </h3>
                    <span className="text-[11px] font-medium text-emerald-600 max-md:text-[#008F55]">
                      ● Active Channel
                    </span>
                  </div>
                </div>
                <div className="hidden sm:block shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    icon="attach_file"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Share Techpack
                  </Button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-3 py-4 sm:px-4 sm:py-5 space-y-4 bg-surface-container-low/30 max-md:bg-[#F7F5F0]">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-secondary text-xs">
                    <span className="material-symbols-outlined text-[32px] mb-2">forum</span>
                    <p>Send a message to start communicating.</p>
                  </div>
                ) : (
                  groupedMessages.map((group) => (
                    <div key={group.day} className="space-y-3">
                      <div className="flex justify-center py-1">
                        <span className="rounded-full border border-[#E9DCCB] bg-white/90 px-3 py-1 text-[10.5px] font-semibold tracking-wide text-[#81786C] shadow-[0_1px_2px_rgba(23,24,28,0.04)]">
                          {group.day}
                        </span>
                      </div>
                      {group.items.map((m) => (
                        <div key={m.id} className={`flex items-end gap-2 ${m.isMe ? "justify-end" : "justify-start"}`}>
                          {!m.isMe && (
                            <div className="mb-5 h-7 w-7 shrink-0 rounded-full border border-[#E9DCCB] bg-[#F8E0C8] text-[9px] font-bold text-[#A96B08] flex items-center justify-center">
                              {getInitials(m.senderName || activeChat.name)}
                            </div>
                          )}
                          <div
                            className={`w-fit max-w-[86%] sm:max-w-[min(82%,420px)] px-3.5 py-2.5 max-md:rounded-[17px] rounded-2xl text-[13px] leading-[1.55] shadow-[0_2px_8px_rgba(23,24,28,0.045)] ${
                              m.isMe
                                ? "bg-[#F8E0C8] text-[#17181C] rounded-br-[5px]"
                                : "bg-white border border-[#E9DCCB] text-[#25231F] rounded-bl-[5px]"
                            }`}
                          >
                            {!m.isMe && (
                              <p className="mb-1.5 text-[11px] font-bold tracking-[0.01em] text-[#B87409]">
                                {m.senderName}
                              </p>
                            )}
                            <p className="whitespace-pre-wrap break-words">{m.body}</p>
                            <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-[#8A8175]">
                              <span>{m.time}</span>
                              {m.isMe && (
                                <span className="material-symbols-outlined text-[13px] text-[#B87409]">done_all</span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSendMessage}
                className="p-4 max-md:p-3 border-t border-surface-container-high max-md:border-[#E9DCCB] flex items-center gap-2.5 bg-surface-container-lowest max-md:bg-white"
              >
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Type a message or milestone update..."
                  className="flex-1 h-11 px-4 rounded-xl max-md:rounded-[12px] border border-outline-variant/40 max-md:border-[#E9DCCB] text-sm max-md:text-[13px] focus:outline-none focus:border-primary max-md:focus:border-[#D68B0E]"
                />
                <button
                  type="submit"
                  disabled={sending || !messageText.trim()}
                  aria-label="Send message"
                  title="Send message"
                  className="h-11 w-11 shrink-0 rounded-full max-md:rounded-[12px] bg-[#D68B0E] text-white flex items-center justify-center shadow-sm hover:bg-[#B87409] active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[20px]">send</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-secondary">
              <div className="w-16 h-16 rounded-2xl bg-surface-container-low flex items-center justify-center mb-3">
                <span className="material-symbols-outlined text-[32px] text-secondary">
                  chat
                </span>
              </div>
              <h3 className="font-bold text-sm text-on-surface">No Conversation Selected</h3>
              <p className="text-xs text-secondary mt-1 max-w-xs">
                When an RFQ or purchase order is initiated, a dedicated direct messaging channel will be created here.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[400px] items-center justify-center text-xs font-medium text-[#5C5852]">
          Loading messages...
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
