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
