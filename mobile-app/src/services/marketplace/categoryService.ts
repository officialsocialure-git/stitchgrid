import { apiGet } from '@/services/api';
import type {
  CategoryHubSummaryResponse,
  MarketplaceCategoriesResponse,
  MarketplaceCategoryGroup,
} from '@/types';

export async function fetchMarketplaceCategories(
  group?: MarketplaceCategoryGroup,
): Promise<MarketplaceCategoriesResponse> {
  const query = group ? `?group=${encodeURIComponent(group)}` : '';
  return apiGet<MarketplaceCategoriesResponse>(`/marketplace-categories${query}`);
}

export async function fetchCategoryHubSummary(): Promise<CategoryHubSummaryResponse> {
  try {
    return await apiGet<CategoryHubSummaryResponse>('/category-hub');
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    // Older production deployments may not yet expose the category-hub summary route.
    // Fall back to the already-supported public marketplace categories endpoint.
    if (!/route not found|not found|404/i.test(message)) throw error;
    const fallback = await apiGet<{
      categories?: CategoryHubSummaryResponse['categories'];
      supplierSourcing?: CategoryHubSummaryResponse['categories'];
      productGarment?: CategoryHubSummaryResponse['categories'];
    }>('/marketplace-categories');
    return {
      categories: Array.isArray(fallback?.categories) ? fallback.categories : [
        ...(fallback?.supplierSourcing || []),
        ...(fallback?.productGarment || []),
      ],
      productCounts: {},
      supplierCounts: {},
      capabilityCounts: {},
    };
  }
}

export async function fetchSuppliersByCapability(q: string): Promise<any[]> {
  const result = await apiGet<any[]>(`/suppliers?q=${encodeURIComponent(q)}`);
  return Array.isArray(result) ? result : [];
}
