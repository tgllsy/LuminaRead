import { apiClient } from '../../../shared/api'
import type { FullTextSearchResponse, StatsOverview } from '../types'

export const searchStatsApi = {
  search: (query: string, limit = 60) => apiClient.get<FullTextSearchResponse>('/api/search', { params: { q: query.trim(), limit } }),
  getReadingStats: () => apiClient.get<StatsOverview>('/api/stats/overview'),
}
