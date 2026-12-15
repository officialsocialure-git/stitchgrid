"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ALL_RESOURCE_ARTICLES,
  RESOURCE_SECTIONS,
  findResourceArticle,
  type ResourceArticle,
  type ResourceSectionId,
} from "@/components/marketplace/resourcesData";

function ResourcesHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlTopic = searchParams.get("topic");
  const urlSection = searchParams.get("section") as ResourceSectionId | null;
  const isGuestQuery = searchParams.get("guest") === "1";

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeSection, setActiveSection] = useState<"all" | ResourceSectionId>("all");
  const [selectedTopicId, setSelectedTopicId] = useState<string>(() =>
    findResourceArticle(urlTopic).id
  );
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsAuthenticated(Boolean(localStorage.getItem("sg_token")));
  }, []);

  useEffect(() => {
    if (urlTopic) {
      const found = findResourceArticle(urlTopic);
      setSelectedTopicId(found.id);
      setActiveSection(found.sectionId);
    } else if (
      urlSection &&
      RESOURCE_SECTIONS.some((section) => section.id === urlSection)
    ) {
      setActiveSection(urlSection);
      const sec = RESOURCE_SECTIONS.find((s) => s.id === urlSection);
      if (sec?.items[0]) setSelectedTopicId(sec.items[0].id);
    } else {
      setActiveSection("all");
    }
  }, [urlTopic, urlSection]);

  const guestMode = !isAuthenticated || isGuestQuery;
  const guestQuery = guestMode ? "?guest=1" : "";

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return RESOURCE_SECTIONS.filter(
      (sec) => activeSection === "all" || sec.id === activeSection
    )
      .map((sec) => ({
        ...sec,
        items: q
          ? sec.items.filter(
              (item) =>
                item.title.toLowerCase().includes(q) ||
                item.summary.toLowerCase().includes(q) ||
                item.blocks.some(
                  (b) =>
                    b.heading.toLowerCase().includes(q) ||
                    b.body.toLowerCase().includes(q)
                )
            )
          : sec.items,
      }))
      .filter((sec) => sec.items.length > 0);
  }, [activeSection, searchQuery]);

  const visibleArticles: ResourceArticle[] = useMemo(
    () => filteredSections.flatMap((sec) => sec.items),
    [filteredSections]
  );

  const activeArticle: ResourceArticle = useMemo(() => {
    const direct = ALL_RESOURCE_ARTICLES.find((a) => a.id === selectedTopicId);
    if (direct) return direct;
    return visibleArticles[0] || ALL_RESOURCE_ARTICLES[0];
  }, [selectedTopicId, visibleArticles]);

  const activeIndex = ALL_RESOURCE_ARTICLES.findIndex(
    (a) => a.id === activeArticle.id
  );
  const prevArticle =
    activeIndex > 0 ? ALL_RESOURCE_ARTICLES[activeIndex - 1] : null;
  const nextArticle =
    activeIndex >= 0 && activeIndex < ALL_RESOURCE_ARTICLES.length - 1
      ? ALL_RESOURCE_ARTICLES[activeIndex + 1]
      : null;

  const selectTopic = (topicId: string) => {
    setSelectedTopicId(topicId);
    const qs = new URLSearchParams();
    qs.set("topic", topicId);
    if (guestMode) qs.set("guest", "1");
    router.replace(`/resources?${qs.toString()}`, { scroll: false });
  };

  const selectSectionFilter = (section: "all" | ResourceSectionId) => {
    setActiveSection(section);
    const qs = new URLSearchParams();
    if (section !== "all") {
      qs.set("section", section);
      const sec = RESOURCE_SECTIONS.find((s) => s.id === section);
      if (sec?.items[0]) {
        setSelectedTopicId(sec.items[0].id);
      }
    }
    if (guestMode) qs.set("guest", "1");
    const q = qs.toString();
    router.replace(q ? `/resources?${q}` : "/resources", { scroll: false });
  };

  const handleActionHref = (cta: ResourceArticle["primaryCta"]) => {
    if (cta.href.startsWith("mailto:")) {
      window.location.href = cta.href;
      return;
    }
    if (cta.authRequired && !isAuthenticated) {
      router.push(`/login?redirect=${encodeURIComponent(cta.href)}`);
      return;
    }
    if (cta.guestAppend && guestMode) {
      const [basePath, hash] = cta.href.split("#");
      const sep = basePath.includes("?") ? "&" : "?";
      const target = `${basePath}${sep}guest=1${hash ? `#${hash}` : ""}`;
      router.push(target);
      return;
    }
    router.push(cta.href);
  };

  return (
    <div className="min-h-screen bg-[#FDFCF8] text-[#17181C]">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-[#E9DCCB] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => router.push(`/buyer/products${guestQuery}`)}
              className="text-xl font-black tracking-tight sm:text-2xl"
              aria-label="STITCHGRID Home"
            >
              <span className="text-[#17181C]">STITCH</span>
              <span className="text-[#D68B0E]">GRID</span>
            </button>
            <span className="hidden h-5 w-px bg-[#E9DCCB] sm:inline-block" />
            <span className="hidden rounded-full bg-[#F8E0C8] px-3 py-1 text-xs font-bold text-[#17181C] sm:inline-block">
              Resource Center
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => router.push(`/buyer/categories${guestQuery}`)}
              className="hidden rounded-lg border border-[#E9DCCB] bg-white px-3.5 py-2 text-xs font-semibold text-[#17181C] transition hover:border-[#D68B0E] hover:text-[#D68B0E] sm:inline-flex"
            >
              All Categories
            </button>
            <button
              type="button"
              onClick={() => router.push(`/buyer/products${guestQuery}`)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D68B0E] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#B87409] sm:text-sm"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Back to Marketplace</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero & Search Banner */}
      <section className="border-b border-[#E9DCCB] bg-gradient-to-r from-[#FDFCF8] via-[#FFF6E8] to-[#F8E0C8]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-[#B87409]">
                STITCHGRID Guides & Help
              </p>
              <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-[#17181C] sm:text-3xl">
                Resources for B2B Apparel & Textile Sourcing
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#5C5852]">
                Step-by-step guides for buyers and manufacturers—covering product discovery, RFQs,
                quotations, sampling, textile standards, and order support.
              </p>
            </div>

            <div className="w-full max-w-md">
              <label htmlFor="resource-search" className="sr-only">
                Search resources and guides
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-[#E9DCCB] bg-white px-3.5 py-2.5 shadow-sm focus-within:border-[#D68B0E]">
                <span className="material-symbols-outlined text-[20px] text-[#D68B0E]">
                  search
                </span>
                <input
                  id="resource-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search guides (e.g. RFQ, Fabric, MOQ, Payment)..."
                  className="w-full bg-transparent text-sm text-[#17181C] placeholder-[#8F877D] outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-xs font-semibold text-[#5C5852] hover:text-[#17181C]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Section Filter Pills */}
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectSectionFilter("all")}
              className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                activeSection === "all"
                  ? "border-[#D68B0E] bg-[#D68B0E] text-white"
                  : "border-[#E9DCCB] bg-white text-[#17181C] hover:border-[#D68B0E] hover:text-[#B87409]"
              }`}
            >
              All Resources ({ALL_RESOURCE_ARTICLES.length})
            </button>
            {RESOURCE_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectSectionFilter(sec.id)}
                className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                  activeSection === sec.id
                    ? "border-[#D68B0E] bg-[#D68B0E] text-white"
                    : "border-[#E9DCCB] bg-white text-[#17181C] hover:border-[#D68B0E] hover:text-[#B87409]"
                }`}
              >
                {sec.title} ({sec.items.length})
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Content Layout: Left Guide Directory + Right Article Viewer */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Sidebar Directory */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-5 rounded-2xl border border-[#E9DCCB] bg-white p-5">
            {filteredSections.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-sm font-semibold text-[#17181C]">No matching guides found</p>
                <p className="mt-1 text-xs text-[#5C5852]">
                  Try clearing your search or choosing another section.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    selectSectionFilter("all");
                  }}
                  className="mt-3 rounded-lg bg-[#F8E0C8] px-3 py-1.5 text-xs font-bold text-[#17181C]"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredSections.map((section) => (
                <div key={section.id} className="space-y-2">
                  <h2 className="border-b border-[#E9DCCB] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#B87409]">
                    {section.title}
                  </h2>
                  <ul className="space-y-1">
                    {section.items.map((item) => {
                      const isActive = item.id === activeArticle.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => selectTopic(item.id)}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${
                              isActive
                                ? "bg-[#FFF4DF] font-bold text-[#B87409]"
                                : "font-medium text-[#5C5852] hover:bg-[#FDFCF8] hover:text-[#17181C]"
                            }`}
                          >
                            <span>{item.title}</span>
                            {isActive && (
                              <span className="material-symbols-outlined text-[16px] text-[#D68B0E]">
                                chevron_right
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Active Guide Article */}
        <article className="lg:col-span-8">
          <div className="rounded-2xl border border-[#E9DCCB] bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5852]">
              <button
                type="button"
                onClick={() => selectSectionFilter("all")}
                className="font-semibold text-[#B87409] hover:underline"
              >
                Resources
              </button>
              <span>/</span>
              <button
                type="button"
                onClick={() => selectSectionFilter(activeArticle.sectionId)}
                className="font-semibold text-[#B87409] hover:underline"
              >
                {activeArticle.sectionTitle}
              </button>
              <span>/</span>
              <span className="font-medium text-[#17181C]">{activeArticle.title}</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-[#F8E0C8] px-3 py-1 text-xs font-bold text-[#17181C]">
                {activeArticle.sectionTitle}
              </span>
              <span className="text-xs font-medium text-[#6E685F]">
                {activeArticle.readTime}
              </span>
            </div>

            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-[#17181C] sm:text-3xl">
              {activeArticle.title}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#5C5852]">
              {activeArticle.summary}
            </p>

            <div className="mt-8 space-y-6">
              {activeArticle.blocks.map((block) => (
                <section
                  key={block.heading}
                  className="rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-5"
                >
                  <h3 className="text-base font-bold text-[#17181C] sm:text-lg">
                    {block.heading}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5C5852] sm:text-[15px]">
                    {block.body}
                  </p>
                  {block.bullets && block.bullets.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {block.bullets.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex items-start gap-2.5 text-sm leading-relaxed text-[#17181C]"
                        >
                          <span className="material-symbols-outlined mt-0.5 text-[16px] text-[#008F55]">
                            check_circle
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            {activeArticle.tip && (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#E9DCCB] bg-[#FFF4DF] p-4">
                <span className="material-symbols-outlined mt-0.5 text-[20px] text-[#D68B0E]">
                  lightbulb
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-[#B87409]">
                    Sourcing Tip
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[#17181C]">
                    {activeArticle.tip}
                  </p>
                </div>
              </div>
            )}

            {/* Action CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[#E9DCCB] pt-6">
              <button
                type="button"
                onClick={() => handleActionHref(activeArticle.primaryCta)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#D68B0E] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#B87409]"
              >
                <span>{activeArticle.primaryCta.label}</span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>

              {activeArticle.secondaryCta && (
                <button
                  type="button"
                  onClick={() => handleActionHref(activeArticle.secondaryCta!)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E9DCCB] bg-white px-5 py-2.5 text-sm font-semibold text-[#17181C] transition hover:border-[#D68B0E] hover:text-[#B87409]"
                >
                  <span>{activeArticle.secondaryCta.label}</span>
                </button>
              )}
            </div>

            {/* Previous / Next Article Links */}
            <div className="mt-8 grid grid-cols-1 gap-3 border-t border-[#E9DCCB] pt-6 sm:grid-cols-2">
              {prevArticle ? (
                <button
                  type="button"
                  onClick={() => selectTopic(prevArticle.id)}
                  className="flex flex-col items-start rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-4 text-left transition hover:border-[#D68B0E]"
                >
                  <span className="text-xs font-semibold text-[#6E685F]">← Previous Guide</span>
                  <span className="mt-1 text-sm font-bold text-[#17181C]">
                    {prevArticle.title}
                  </span>
                </button>
              ) : (
                <div />
              )}

              {nextArticle && (
                <button
                  type="button"
                  onClick={() => selectTopic(nextArticle.id)}
                  className="flex flex-col items-end rounded-xl border border-[#E9DCCB] bg-[#FDFCF8] p-4 text-right transition hover:border-[#D68B0E]"
                >
                  <span className="text-xs font-semibold text-[#6E685F]">Next Guide →</span>
                  <span className="mt-1 text-sm font-bold text-[#17181C]">
                    {nextArticle.title}
                  </span>
                </button>
              )}
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}

export default function ResourcesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FDFCF8] text-sm font-medium text-[#5C5852]">
          Loading STITCHGRID Resource Center...
        </div>
      }
    >
      <ResourcesHubContent />
    </Suspense>
  );
}
