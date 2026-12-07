import { PromotionalBannerAnimation, Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";

export type PromotionalBannerSeedEntry = {
  slug: string;
  title: string;
  subtitle: string | null;
  ctaLabel: string;
  ctaDestination: string;
  ctaParams: Record<string, string>;
  assetRef: string;
  imageUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  animationType: PromotionalBannerAnimation;
};

export const PROMOTIONAL_BANNERS_DATA: readonly PromotionalBannerSeedEntry[] = [
  {
    slug: "fabric-to-fashion",
    title: "From Fabric to Fashion",
    subtitle: "Source, Design & Manufacture",
    ctaLabel: "Explore Now",
    ctaDestination: "/buyer/products",
    ctaParams: {
      categorySlug: "fabrics",
      category: "Fabrics",
      campaign: "fabric-to-fashion",
    },
    assetRef: "assets/image/banners/fabric-to-fashion",
    imageUrl: null,
    displayOrder: 1,
    isActive: true,
    animationType: "FABRIC_TO_FASHION",
  },
  {
    slug: "floating-products",
    title: "Trending Sourcing Products",
    subtitle: "Garments • Fabrics • Trims",
    ctaLabel: "Explore Now",
    ctaDestination: "/buyer/products",
    ctaParams: {
      sort: "POPULAR",
      campaign: "trending-sourcing",
    },
    assetRef: "assets/image/banners/floating-products",
    imageUrl: null,
    displayOrder: 2,
    isActive: true,
    animationType: "FLOATING_PRODUCTS",
  },
  {
    slug: "new-collection",
    title: "Discover New Collections",
    subtitle: "New Season Garment Lineup",
    ctaLabel: "Explore Collection",
    ctaDestination: "/buyer/products",
    ctaParams: {
      sort: "NEWEST",
      categorySlug: "garments",
      category: "Garments",
      collection: "new-season",
    },
    assetRef: "assets/image/banners/new-collection",
    imageUrl: null,
    displayOrder: 3,
    isActive: true,
    animationType: "SLIDING_COLLECTION",
  },
  {
    slug: "manufacturing",
    title: "The Power of Manufacturing",
    subtitle: "From Sampling to Bulk Production",
    ctaLabel: "Explore Now",
    ctaDestination: "/buyer/products",
    ctaParams: {
      sort: "RECOMMENDED",
      categorySlug: "all-categories",
      campaign: "manufacturing-power",
    },
    assetRef: "assets/image/banners/manufacturing",
    imageUrl: null,
    displayOrder: 4,
    isActive: true,
    animationType: "STITCHING_MANUFACTURING",
  },
  {
    slug: "trending-products",
    title: "Explore Trending Products",
    subtitle: "Discover, Source, Customize & Manufacture",
    ctaLabel: "Discover Now",
    ctaDestination: "/buyer/products",
    ctaParams: {
      sort: "POPULAR",
      categorySlug: "all-categories",
      campaign: "trending-products",
    },
    assetRef: "assets/image/banners/trending-products",
    imageUrl: null,
    displayOrder: 5,
    isActive: true,
    animationType: "CARDS_3D_SHOWCASE",
  },
];

export async function ensurePromotionalBannersSeeded() {
  const count = await prisma.promotionalBanner.count();
  if (count > 0) return;
  await seedPromotionalBanners();
}

export async function seedPromotionalBanners() {
  for (const item of PROMOTIONAL_BANNERS_DATA) {
    await prisma.promotionalBanner.upsert({
      where: { slug: item.slug },
      update: {
        title: item.title,
        subtitle: item.subtitle,
        ctaLabel: item.ctaLabel,
        ctaDestination: item.ctaDestination,
        ctaParams: item.ctaParams as Prisma.InputJsonValue,
        assetRef: item.assetRef,
        imageUrl: item.imageUrl,
        displayOrder: item.displayOrder,
        isActive: item.isActive,
        animationType: item.animationType,
      },
      create: {
        ...item,
        ctaParams: item.ctaParams as Prisma.InputJsonValue,
      },
    });
  }
}
