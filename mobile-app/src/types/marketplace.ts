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

export interface StructuredSearchProduct {
  id: string;
  name: string;
  itemType: string;
  businessCategory: string | null;
  imageUrl: string | null;
  unitPrice: number | string | null;
  moq: number | null;
}

export interface StructuredSearchSupplier {
  id: string;
  supplierProfileId: string | null;
  name: string;
  city: string | null;
  businessType: string | null;
}

export interface StructuredSearchCategory {
  id: string;
  name: string;
  slug: string;
  categoryGroup: MarketplaceCategoryGroup;
  filterType: MarketplaceCategoryFilterType;
  filterValue: string | null;
}

export interface SearchSuggestionsResponse {
  suggestions: string[];
  structured?: {
    products: StructuredSearchProduct[];
    suppliers: StructuredSearchSupplier[];
    categories: StructuredSearchCategory[];
  };
}

export interface ImageSearchProductItem {
  id: string;
  name: string;
  itemType: string;
  businessCategory?: string | null;
  imageUrl?: string | null;
  images?: { imageUrl: string; sortOrder?: number }[];
  unitPrice?: number | string | null;
  maxUnitPrice?: number | string | null;
  moq?: number | null;
  supplierProfile?: {
    organization?: {
      id: string;
      name: string;
      city?: string | null;
      country?: string | null;
      verificationStatus?: string;
    };
  };
}

export interface ImageSearchResponse {
  items: ImageSearchProductItem[];
  total: number;
  detectedAttributes: {
    source: 'GALLERY' | 'CAMERA';
    processedBytes: number;
    preferredCategory: string;
    matchedKeywords: string[];
  };
}

export interface CategoryHubSummaryResponse {
  categories: MarketplaceCategory[];
  productCounts: Record<string, number>;
  supplierCounts: Record<string, number>;
  capabilityCounts: Record<string, number>;
}
