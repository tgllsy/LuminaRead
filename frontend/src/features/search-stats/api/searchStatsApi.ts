import { apiClient } from '../../../shared/api'
import { DEFAULT_SEARCH_LIMIT } from '../constants'
import type { FullTextSearchResponse, StatsOverview } from '../types'

export const searchStatsApi = {
  /**
   * 全文与笔记跨书检索
   */
  async search(query: string, limit: number = DEFAULT_SEARCH_LIMIT): Promise<FullTextSearchResponse> {
    return await apiClient.get<FullTextSearchResponse>('/api/search', {
      params: { q: query.trim(), limit },
    })
  },

  /**
   * 获取近 35 天阅读统计概览与日历热力图
   */
  async getReadingStats(): Promise<StatsOverview> {
    return await apiClient.get<StatsOverview>('/api/stats/overview')
  },
}
