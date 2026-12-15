"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BANNER_ASSETS,
  getCategoryImageUrl,
  resolveMediaUrl,
  type MarketplaceCategory,
  type PromotionalBanner,
  type TrendingCreatorItem,
} from "./homeConfig";

/* ==================== DUAL CATEGORY SECTION ==================== */
export function DualCategorySection({
  supplierSourcing,
  productGarment,
  selectedSlug,
  loading,
  error,
  onSelectCategory,
  onRetry,
}: {
  supplierSourcing: MarketplaceCategory[];
  productGarment: MarketplaceCategory[];
  selectedSlug: string;
  loading: boolean;
  error: string;
  onSelectCategory: (category: MarketplaceCategory) => void;
  onRetry: () => void;
}) {
  if (loading && supplierSourcing.length === 0 && productGarment.length === 0) {
    return (
      <section className="sg-dual-cats" aria-label="Categories loading">
        {[0, 1].map((rowIdx) => (
          <div className="sg-cats-row" key={rowIdx}>
            {Array.from({ length: 6 }).map((_, idx) => (
              <div className="sg-cat-skeleton" key={idx}>
                <div className="sg-cat-skeleton-circle" />
                <div className="sg-cat-skeleton-line" />
              </div>
            ))}
          </div>
        ))}
      </section>
    );
  }

  if (error && supplierSourcing.length === 0 && productGarment.length === 0) {
    return (
      <section className="sg-cats-error">
        <span>{error}</span>
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </section>
    );
  }

  if (supplierSourcing.length === 0 && productGarment.length === 0) {
    return null;
  }

  const mobileHiddenCategorySlugs = new Set([
    "leather-and-synthetic",
    "home-textiles",
    "sustainable-materials",
    "textile-machinery",
    "washing-and-finishing",
    "caps-and-hats",
    "socks",
    "scarves-and-stoles",
    "towels-and-bath-linen",
    "bedsheets-and-home-furnishing",
  ]);

  const renderCategoryItem = (item: MarketplaceCategory) => {
    const isAll = item.slug === "all-categories";
    const isSelected = selectedSlug === item.slug || (isAll && (!selectedSlug || selectedSlug === "all-categories"));
    const imgUrl = getCategoryImageUrl(item.slug, item.imageRef);

    return (
      <button
        key={item.id || item.slug}
        type="button"
        onClick={() => onSelectCategory(item)}
        className={`sg-cat-item ${isSelected ? "active" : ""} ${mobileHiddenCategorySlugs.has(item.slug) ? "sg-category-hide-mobile" : ""}`}
        aria-pressed={isSelected}
      >
        <span className={`sg-cat-circle ${isAll ? "is-all" : ""} ${isSelected ? "active" : ""}`}>
          {isAll ? (
            <svg viewBox="0 0 24 24" className="sg-all-grid-icon" aria-hidden="true">
              <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
              <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
              <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
              <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
            </svg>
          ) : imgUrl ? (
            <img src={imgUrl} alt={item.name} loading="lazy" />
          ) : (
            <span className="material-symbols-outlined">category</span>
          )}
        </span>
        <span className={`sg-cat-label ${isSelected ? "active" : ""}`}>{item.name}</span>
      </button>
    );
  };

  return (
    <section className="sg-dual-cats" aria-label="Marketplace categories">
      {supplierSourcing.length > 0 && (
        <div className="sg-cats-row" role="list" aria-label="Main sourcing categories">
          {supplierSourcing.map(renderCategoryItem)}
        </div>
      )}
      {productGarment.length > 0 && (
        <div className="sg-cats-row" role="list" aria-label="Product and garment subcategories">
          {productGarment.map(renderCategoryItem)}
        </div>
      )}
    </section>
  );
}

/* ==================== PROMOTIONAL HERO CAROUSEL ==================== */
export function PromotionalCarousel({
  banners,
  loading,
  error,
  onPressBanner,
  onRetry,
}: {
  banners: PromotionalBanner[];
  loading: boolean;
  error: string;
  onPressBanner: (banner: PromotionalBanner) => void;
  onRetry: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [floatingIdx, setFloatingIdx] = useState(0);
  const [trendingPairIdx, setTrendingPairIdx] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeIndex >= banners.length && banners.length > 0) {
      setActiveIndex(0);
    }
  }, [banners.length, activeIndex]);

  useEffect(() => {
    if (paused || banners.length <= 1) return;
    const current = banners[activeIndex];
    const delayMs =
      current?.animationType === "FABRIC_TO_FASHION"
        ? 7200
        : current?.animationType === "STITCHING_MANUFACTURING"
          ? 5600
          : 4500;
    const timer = window.setTimeout(() => {
      const next = (activeIndex + 1) % banners.length;
      setActiveIndex(next);
      if (trackRef.current) {
        trackRef.current.scrollTo({
          left: next * trackRef.current.clientWidth,
          behavior: "smooth",
        });
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [activeIndex, banners, paused]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setFloatingIdx((prev) => (prev + 1) % BANNER_ASSETS.floatingProducts.length);
      setTrendingPairIdx((prev) => (prev + 1) % BANNER_ASSETS.trendingPairs.length);
    }, 2400);
    return () => window.clearInterval(t);
  }, []);

  const jumpToSlide = (idx: number) => {
    setActiveIndex(idx);
    if (trackRef.current) {
      trackRef.current.scrollTo({
        left: idx * trackRef.current.clientWidth,
        behavior: "smooth",
      });
    }
  };

  const handleTrackScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    if (nextIdx >= 0 && nextIdx < banners.length && nextIdx !== activeIndex) {
      setActiveIndex(nextIdx);
    }
  };

  if (loading && banners.length === 0) {
    return <div className="sg-hero-skeleton" />;
  }

  if (error && banners.length === 0) {
    return (
      <div className="sg-hero-error">
        <span>{error}</span>
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }

  if (banners.length === 0) return null;

  return (
    <section
      className="sg-hero-wrapper"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
      aria-label="Promotional highlights"
    >
      <div className="sg-hero-frame">
        <div ref={trackRef} className="sg-hero-track" onScroll={handleTrackScroll}>
          {banners.map((banner, idx) => {
            const floatingPhoto = BANNER_ASSETS.floatingProducts[floatingIdx];
            const trendingPair = BANNER_ASSETS.trendingPairs[trendingPairIdx] || BANNER_ASSETS.trendingPairs[0];

            return (
              <button
                key={banner.id || banner.slug || idx}
                type="button"
                className="sg-hero-slide"
                onClick={() => onPressBanner(banner)}
              >
                {banner.imageUrl ? (
                  <div className="sg-hero-video-box">
                    <img
                      src={resolveMediaUrl(banner.imageUrl)}
                      alt={banner.title}
                      className="sg-hero-media-cover"
                    />
                    <div className="sg-hero-scrim" />
                    <div className="sg-hero-copy-light">
                      <h3>{banner.title}</h3>
                      {banner.subtitle ? <p>{banner.subtitle}</p> : null}
                    </div>
                  </div>
                ) : banner.animationType === "FABRIC_TO_FASHION" ? (
                  <div className="sg-hero-video-box">
                    <video
                      className="sg-hero-media-cover"
                      src={BANNER_ASSETS.fabricToFashion.video}
                      poster={BANNER_ASSETS.fabricToFashion.poster}
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="metadata"
                    />
                    <div className="sg-hero-scrim" />
                    <div className="sg-hero-copy-light">
                      <h3>{banner.title}</h3>
                      {banner.subtitle ? <p>{banner.subtitle}</p> : null}
                    </div>
                  </div>
                ) : banner.animationType === "STITCHING_MANUFACTURING" ? (
                  <div className="sg-hero-video-box">
                    <video
                      className="sg-hero-media-cover"
                      src={BANNER_ASSETS.manufacturing.video}
                      poster={BANNER_ASSETS.manufacturing.poster}
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="metadata"
                    />
                    <div className="sg-hero-scrim" />
                    <div className="sg-hero-copy-light">
                      <h3>{banner.title}</h3>
                      {banner.subtitle ? <p>{banner.subtitle}</p> : null}
                    </div>
                  </div>
                ) : banner.animationType === "FLOATING_PRODUCTS" ? (
                  <div className="sg-hero-showcase-box">
                    <img
                      src={floatingPhoto.image}
                      alt={floatingPhoto.label}
                      className="sg-hero-media-cover"
                    />
                    <div className="sg-hero-copy-dark">
                      <h3>{banner.title}</h3>
                      {banner.subtitle ? <p>{banner.subtitle}</p> : null}
                    </div>
                  </div>
                ) : banner.animationType === "SLIDING_COLLECTION" ? (
                  <div className="sg-hero-gradient-slide">
                    <div className="sg-hero-collection-copy">
                      <h3>{banner.title}</h3>
                      {banner.subtitle ? <p>{banner.subtitle}</p> : null}
                    </div>
                    <div className="sg-hero-collection-cards">
                      {BANNER_ASSETS.newCollection.slice(0, 3).map((src, i) => (
                        <span key={i} className="sg-hero-model-card">
                          <img src={src} alt="New collection apparel" />
                        </span>
                      ))}
                    </div>
                  </div>
                ) : banner.animationType === "CARDS_3D_SHOWCASE" ? (
                  <div className="sg-hero-gradient-slide sg-hero-trending-slide">
                    <div className="sg-hero-trending-pair">
                      {trendingPair.map((card) => (
                        <span key={card.label} className="sg-hero-trending-card">
                          <img src={card.image} alt={card.label} />
                          <span className="sg-hero-trending-caption">{card.label}</span>
                        </span>
                      ))}
                    </div>
                    <div className="sg-hero-trending-copy">
                      <h3>{banner.title}</h3>
                      {banner.subtitle ? <p>{banner.subtitle}</p> : null}
                    </div>
                  </div>
                ) : (
                  <div className="sg-hero-video-box">
                    <img
                      src={BANNER_ASSETS.fabricToFashion.poster}
                      alt={banner.title}
                      className="sg-hero-media-cover"
                    />
                    <div className="sg-hero-scrim" />
                    <div className="sg-hero-copy-light">
                      <h3>{banner.title}</h3>
                      {banner.subtitle ? <p>{banner.subtitle}</p> : null}
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {banners.length > 1 && (
        <div className="sg-hero-dots" role="tablist" aria-label="Banner slides">
          {banners.map((b, i) => (
            <button
              key={b.id || b.slug || i}
              type="button"
              onClick={() => jumpToSlide(i)}
              className={`sg-hero-dot ${i === activeIndex ? "active" : ""}`}
              aria-label={`Slide ${i + 1}: ${b.title}`}
              aria-selected={i === activeIndex}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/* ==================== TRENDING CREATORS SECTION ==================== */
function CreatorMarqueeRow({
  items,
  direction,
  onPressCreator,
}: {
  items: TrendingCreatorItem[];
  direction: "ltr" | "rtl";
  onPressCreator: (creator: TrendingCreatorItem) => void;
}) {
  const repeated = useMemo(() => {
    const base = [...items];
    while (base.length < 4) {
      base.push(...items);
    }
    return base;
  }, [items]);

  const durationSec = Math.max(14, repeated.length * 4.5);

  return (
    <div className="sg-marquee-clip">
      <div
        className={`sg-marquee-track ${direction === "ltr" ? "dir-ltr" : "dir-rtl"}`}
        style={{ ["--marquee-duration" as string]: `${durationSec}s` }}
      >
        {[...repeated, ...repeated].map((creator, idx) => {
          const title = creator.name?.trim()
            ? creator.name.trim().toUpperCase()
            : creator.organization?.name?.toUpperCase() || "COLLECTION";
          const img = resolveMediaUrl(creator.imageUrl);
          return (
            <button
              key={`${direction}-${creator.id}-${idx}`}
              type="button"
              onClick={() => onPressCreator(creator)}
              className="sg-creator-card"
            >
              {img ? <img src={img} alt={title} loading="lazy" /> : null}
              <span className="sg-creator-overlay">
                <strong className="sg-creator-name">{title}</strong>
                <span className="sg-creator-pill">
                  <span>View Detail</span>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TrendingCreatorsSection({
  creators,
  loading,
  error,
  onPressCreator,
  onPressViewAll,
  onRetry,
}: {
  creators: TrendingCreatorItem[];
  loading: boolean;
  error: string;
  onPressCreator: (creator: TrendingCreatorItem) => void;
  onPressViewAll: () => void;
  onRetry: () => void;
}) {
  const { upperRow, lowerRow } = useMemo(() => {
    if (creators.length <= 1) {
      return { upperRow: creators, lowerRow: [] as TrendingCreatorItem[] };
    }
    const splitIndex = Math.ceil(creators.length / 2);
    return {
      upperRow: creators.slice(0, splitIndex),
      lowerRow: creators.slice(splitIndex),
    };
  }, [creators]);

  return (
    <section className="sg-creators-section" aria-label="Trending Creators">
      <div className="sg-creators-header">
        <div className="sg-creators-title-wrap">
          <svg viewBox="0 0 24 24" className="sg-flame-svg" aria-hidden="true">
            <path d="M13.2 2.2c.4 2.8-1 4.8-2.8 6.4-1.2 1.1-1.7 2.2-1.5 3.6.9-.4 1.6-1.1 1.9-2.1 1.8 1.3 2.7 3.3 2.2 5.4a3.2 3.2 0 0 1-3.1 2.5c-1.8 0-3.2-1.4-3.2-3.2 0-1.2.5-2.2 1.3-3.1-2.1 1.1-3.5 3.3-3.5 5.8C4.5 20.1 7.8 22 12 22c4.4 0 7.5-2.8 7.5-7 0-3.6-2.2-6.8-6.3-12.8Z" />
          </svg>
          <h2>Trending Creators</h2>
        </div>
        <button type="button" onClick={onPressViewAll} className="sg-creators-view-all">
          <span>View All</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </div>

      {loading ? (
        <div className="sg-creators-skeletons">
          {[0, 1].map((r) => (
            <div className="sg-creators-skeleton-row" key={r}>
              <div className="sg-creators-skeleton-card" />
              <div className="sg-creators-skeleton-card" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="sg-creators-state error">
          <span>{error}</span>
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        </div>
      ) : creators.length === 0 ? (
        <div className="sg-creators-empty">
          <span className="material-symbols-outlined">collections</span>
          <span>Approved supplier creator collections will appear here.</span>
        </div>
      ) : (
        <div className="sg-creators-rows">
          <CreatorMarqueeRow items={upperRow} direction="ltr" onPressCreator={onPressCreator} />
          {lowerRow.length > 0 && (
            <CreatorMarqueeRow items={lowerRow} direction="rtl" onPressCreator={onPressCreator} />
          )}
        </div>
      )}
    </section>
  );
}
