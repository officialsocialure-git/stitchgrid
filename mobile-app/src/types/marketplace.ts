export type MarketplaceCategoryGroup = 'SUPPLIER_SOURCING' | 'PRODUCT_GARMENT';

export type MarketplaceCategoryFilterType =
  | 'ALL'
  | 'BUSINESS_CATEGORY'
  | 'SUBCATEGORY'
  | 'GENDER'
  | 'KEYWORD';

export interface MarketplaceCategory {
  id: string;
  name: string;
  slug: string;
  categoryGroup: MarketplaceCategoryGroup;
  imageRef: string;
  displayOrder: number;
  isActive: boolean;
  filterType: MarketplaceCategoryFilterType;
  filterValue: string | null;
}

export interface MarketplaceCategoriesResponse {
  categories: MarketplaceCategory[];
  supplierSourcing: MarketplaceCategory[];
  productGarment: MarketplaceCategory[];
}

export type PromotionalBannerAnimationType =
  | 'FABRIC_TO_FASHION'
  | 'FLOATING_PRODUCTS'
  | 'SLIDING_COLLECTION'
  | 'STITCHING_MANUFACTURING'
  | 'CARDS_3D_SHOWCASE'
  | 'FADE_SLIDE';

export interface PromotionalBanner {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  ctaLabel: string;
  ctaDestination: string;
  ctaParams: Record<string, string> | null;
  assetRef: string;
  imageUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  animationType: PromotionalBannerAnimationType;
}

export interface PromotionalBannersResponse {
  banners: PromotionalBanner[];
}
