import { apiGet } from '@/services/api';
import type { MarketplaceCategoriesResponse, MarketplaceCategoryGroup } from '@/types';

export async function fetchMarketplaceCategories(
  group?: MarketplaceCategoryGroup,
): Promise<MarketplaceCategoriesResponse> {
  const query = group ? `?group=${encodeURIComponent(group)}` : '';
  return apiGet<MarketplaceCategoriesResponse>(`/marketplace-categories${query}`);
}
