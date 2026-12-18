"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { resolveMediaUrl } from "./homeConfig";

type ReelProduct = { catalogItem: { id: string; name: string; itemType?: string } };
type SupplierReel = {
  id: string;
  title: string;
  videoUrl: string;
  durationSeconds: number;
  impressionCount: number;
  viewCount: number;
  organization: {
    id: string;
    name: string;
    verificationStatus?: string;
    city?: string | null;
    businessMedia?: { url: string }[];
  };
  products?: ReelProduct[];
};

const modulo = (value: number, length: number) => length ? ((value % length) + length) % length : 0;

function getViewerKey() {
  if (typeof window === "undefined") return "anonymous";
  const keyName = "sg_reel_viewer_key";
  let key = window.localStorage.getItem(keyName);
  if (!key) {
    key = `buyer-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
    window.localStorage.setItem(keyName, key);
  }
  return key;
}

export function ViralTrendsReels() {
  const router = useRouter();
  const [reels, setReels] = useState<SupplierReel[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const suppressDeckClick = useRef(false);
  const deckVideoRefs = useRef(new Map<string, HTMLVideoElement>());
  const viewerVideoRefs = useRef(new Map<string, HTMLVideoElement>());
  const viewerScrollRef = useRef<HTMLDivElement>(null);
  const activeReel = reels[modulo(activeIndex, reels.length)];

  const loadReels = useCallback(async () => {
    setLoading(true);
    try {
      const viewerKey = getViewerKey();
      const seed = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const result = await api.get<{ items?: SupplierReel[] } | SupplierReel[]>(
        `/reels/feed?limit=5&seed=${encodeURIComponent(seed)}&viewerKey=${encodeURIComponent(viewerKey)}`
      );
      const items = Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : [];
      setReels(items);
      setActiveIndex(items.length > 1 ? 1 : 0);
    } catch {
      setReels([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobileViewport(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (isMobileViewport) void loadReels();
  }, [loadReels, isMobileViewport]);

  const trackEvent = useCallback(async (
    reelId: string,
    eventType: "IMPRESSION" | "VIEW" | "CLICK",
    watchSeconds = 0
  ) => {
    try {
      const viewerKey = getViewerKey();
      const eventKey = `${viewerKey}-${reelId}-${eventType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await api.post(`/reels/${encodeURIComponent(reelId)}/events`, {
        eventKey, viewerKey, eventType, watchSeconds,
      });
    } catch {
      // Analytics must never interrupt playback.
    }
  }, []);

  useEffect(() => {
    if (!activeReel) return;
    void trackEvent(activeReel.id, "IMPRESSION");
    const timer = window.setTimeout(() => void trackEvent(activeReel.id, "VIEW", 3), 3000);
    return () => window.clearTimeout(timer);
  }, [activeReel?.id, viewerOpen, trackEvent]);

  useEffect(() => {
    reels.forEach((reel, index) => {
      const video = deckVideoRefs.current.get(reel.id);
      if (!video) return;
      video.muted = true;
      if (!viewerOpen && index === modulo(activeIndex, reels.length) && !paused) {
        const play = video.play();
        if (play) play.catch(() => undefined);
      } else {
        video.pause();
      }
    });
  }, [reels, activeIndex, viewerOpen, paused]);

  useEffect(() => {
    if (!viewerOpen) return;
    reels.forEach((reel, index) => {
      const video = viewerVideoRefs.current.get(reel.id);
      if (!video) return;
      video.muted = muted;
      if (index === activeIndex && !paused) {
        const play = video.play();
        if (play) play.catch(() => undefined);
      } else {
        video.pause();
      }
    });
  }, [viewerOpen, activeIndex, muted, reels, paused]);

  const move = useCallback((direction: -1 | 1) => {
    if (reels.length < 2) return;
    setActiveIndex(current => modulo(current + direction, reels.length));
    setDragX(0);
    setPaused(false);
  }, [reels.length]);

  const openViewer = useCallback(() => {
    if (!activeReel) return;
    setViewerOpen(true);
    setPaused(false);
    requestAnimationFrame(() => {
      viewerScrollRef.current?.scrollTo({ top: activeIndex * window.innerHeight, behavior: "auto" });
    });
  }, [activeReel, activeIndex]);

  const openLook = useCallback((reel: SupplierReel) => {
    void trackEvent(reel.id, "CLICK");
    const linkedProductId = reel.products?.[0]?.catalogItem?.id;
    setViewerOpen(false);
    if (linkedProductId) {
      router.push(`/buyer/products/${encodeURIComponent(linkedProductId)}`);
    } else {
      router.push(`/buyer/products?search=${encodeURIComponent(reel.organization.name)}`);
    }
  }, [router, trackEvent]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reels.length < 2) return;
    pointerStart.current = { x: event.clientX, y: event.clientY };
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !pointerStart.current) return;
    const dx = event.clientX - pointerStart.current.x;
    const dy = event.clientY - pointerStart.current.y;
    if (Math.abs(dx) > Math.abs(dy) * 1.15) setDragX(Math.max(-150, Math.min(150, dx)));
  };
  const onPointerUp = () => {
    if (!pointerStart.current) return;
    const dx = dragX;
    setDragging(false);
    pointerStart.current = null;
    if (dx < -38) { suppressDeckClick.current = true; move(1); window.setTimeout(() => { suppressDeckClick.current = false; }, 350); }
    else if (dx > 38) { suppressDeckClick.current = true; move(-1); window.setTimeout(() => { suppressDeckClick.current = false; }, 350); }
    else setDragX(0);
  };

  const slots = useMemo(() => {
    if (!reels.length) return [];
    const n = reels.length;
    return [
      { reel: reels[modulo(activeIndex - 1, n)], position: "left" as const },
      { reel: reels[modulo(activeIndex, n)], position: "center" as const },
      { reel: reels[modulo(activeIndex + 1, n)], position: "right" as const },
    ].filter((slot, index, all) => all.findIndex(item => item.reel.id === slot.reel.id) === index);
  }, [reels, activeIndex]);

  if (!isMobileViewport) return null;

  if (loading) {
    return (
      <section className="sg-viral-section" aria-label="Viral Trends">
        <div className="sg-viral-heading"><div><h2><span>Viral</span> Trends</h2><p>Discover what’s trending in fashion this week</p></div></div>
        <div className="sg-viral-loading"><span /> <span /> <span /></div>
      </section>
    );
  }
  if (!reels.length) return null;

  return (
    <>
      <section className="sg-viral-section" aria-label="Viral Trends">
        <div className="sg-viral-heading">
          <div className="sg-viral-heading-copy">
            <span className="sg-viral-play-mark" aria-hidden="true">▶</span>
            <div><h2><span>Viral</span> Trends</h2><p>Discover what’s trending in fashion this week</p></div>
          </div>
          <button type="button" className="sg-viral-watch-all" onClick={openViewer}>
            <span className="sg-viral-watch-icon">▶</span> Watch All <span aria-hidden="true">→</span>
          </button>
        </div>

        <div
          className={`sg-viral-deck ${dragging ? "is-dragging" : ""}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={(event) => {
            if (suppressDeckClick.current || (event.target as HTMLElement).closest("button")) return;
            openViewer();
          }}
          role="group"
          aria-label="Swipe through trending supplier reels"
        >
          {slots.map(({ reel, position }) => {
            const isActive = position === "center";
            const offset = position === "left" ? -1 : position === "right" ? 1 : 0;
            const translated = isActive ? dragX : offset * 104 + dragX * (position === "left" ? 0.22 : 0.22);
            return (
              <article
                key={reel.id}
                className={`sg-viral-card sg-viral-card-${position}`}
                style={{ transform: `translateX(calc(-50% + ${translated}px)) scale(${isActive ? 1 : 0.88}) rotate(${position === "left" ? -7 : position === "right" ? 7 : 0}deg)`, zIndex: isActive ? 3 : 2 }}
                aria-label={reel.title}
              >
                <video
                  ref={node => { if (node) deckVideoRefs.current.set(reel.id, node); else deckVideoRefs.current.delete(reel.id); }}
                  src={resolveMediaUrl(reel.videoUrl)}
                  muted
                  playsInline
                  loop
                  preload={isActive ? "auto" : "metadata"}
                  poster={undefined}
                  disablePictureInPicture
                  onClick={() => { if (isActive) openViewer(); else move(position === "left" ? -1 : 1); }}
                />
                <div className="sg-viral-card-shade" />
                <div className="sg-viral-card-top">
                  {isActive && <span className="sg-viral-most-shared"><b>▶</b> Most Shared</span>}
                  {reel.organization.verificationStatus === "APPROVED" && <span className="sg-viral-verified">✓ Verified</span>}
                </div>
                <div className="sg-viral-card-bottom">
                  <h3>{reel.title}</h3>
                  <p>{reel.products?.length ? `${reel.products.length} looks · ` : ""}{reel.organization.name}</p>
                  <button type="button" onClick={(event) => { event.stopPropagation(); openLook(reel); }}>
                    Shop this look <span aria-hidden="true">→</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        <div className="sg-viral-dots" aria-label={`Reel ${activeIndex + 1} of ${reels.length}`}>
          {reels.map((reel, index) => (
            <button key={reel.id} type="button" className={index === activeIndex ? "active" : ""} onClick={() => { setActiveIndex(index); setPaused(false); }} aria-label={`Show reel ${index + 1}`} />
          ))}
        </div>
      </section>

      {viewerOpen && (
        <div className="sg-viral-viewer" role="dialog" aria-modal="true" aria-label="Viral Trends Reels">
          <div className="sg-viral-viewer-list" ref={viewerScrollRef} onScroll={(event) => {
            const next = Math.max(0, Math.min(reels.length - 1, Math.round(event.currentTarget.scrollTop / window.innerHeight)));
            if (next !== activeIndex) { setActiveIndex(next); setPaused(false); }
          }}>
            {reels.map((reel, index) => (
              <div className="sg-viral-viewer-slide" key={reel.id}>
                <video
                  ref={node => { if (node) viewerVideoRefs.current.set(reel.id, node); else viewerVideoRefs.current.delete(reel.id); }}
                  src={resolveMediaUrl(reel.videoUrl)}
                  muted={muted}
                  playsInline
                  loop
                  preload={Math.abs(index - activeIndex) <= 1 ? "auto" : "none"}
                  onClick={(event) => {
                    const video = event.currentTarget;
                    if (video.paused) { void video.play().catch(() => undefined); setPaused(false); }
                    else { video.pause(); setPaused(true); }
                  }}
                />
                <div className="sg-viral-viewer-shade" />
                <div className="sg-viral-viewer-copy">
                  <span className="sg-viral-most-shared">▶ {reel.organization.name}</span>
                  <h2>{reel.title}</h2>
                  <p>{reel.products?.length || 0} linked looks · {reel.organization.city || "Verified supplier"}</p>
                  <button type="button" onClick={() => openLook(reel)}>Shop this look <span>→</span></button>
                </div>
              </div>
            ))}
          </div>
          <div className="sg-viral-viewer-controls">
            <button type="button" onClick={() => { setViewerOpen(false); setPaused(false); }} aria-label="Close reels">×</button>
            <button type="button" onClick={() => setMuted(value => !value)} aria-label={muted ? "Unmute reels" : "Mute reels"}>{muted ? "🔇" : "🔊"}</button>
          </div>
        </div>
      )}
    </>
  );
}
