import { apiClient } from './client'
import type { ExportMarkdownResponse, SyncLifeOsResponse } from '../types/export'

/**
 * Single Source of Truth for Markdown note export and LifeOS synchronization APIs.
 */
export const exportApi = {
  async exportMarkdown(bookId: string): Promise<ExportMarkdownResponse> {
    return await apiClient.get<ExportMarkdownResponse>(
      `/api/export/markdown/${encodeURIComponent(bookId)}`
    )
  },

  async syncLifeOs(bookId?: string): Promise<SyncLifeOsResponse> {
    return await apiClient.post<SyncLifeOsResponse>('/api/export/lifeos', {
      ...(bookId ? { book_id: bookId } : {}),
    })
  },
}

/**
 * Canonical client-side Markdown file download helper with deterministic ObjectURL cleanup.
 */
export function downloadMarkdownFile(markdown: string, filename: string = '读书笔记.md'): void {
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
  } finally {
    URL.revokeObjectURL(url)
  }
}
