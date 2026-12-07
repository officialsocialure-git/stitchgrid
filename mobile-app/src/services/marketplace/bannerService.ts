import { apiGet } from '@/services/api';
import type { PromotionalBannersResponse } from '@/types';

export async function fetchPromotionalBanners(): Promise<PromotionalBannersResponse> {
  return apiGet<PromotionalBannersResponse>('/promotional-banners');
}
