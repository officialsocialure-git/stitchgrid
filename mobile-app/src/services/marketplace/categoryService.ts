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
  return apiGet<CategoryHubSummaryResponse>('/category-hub');
}

export async function fetchSuppliersByCapability(q: string): Promise<any[]> {
  const result = await apiGet<any[]>(`/suppliers?q=${encodeURIComponent(q)}`);
  return Array.isArray(result) ? result : [];
}
