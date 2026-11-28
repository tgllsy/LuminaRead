export interface ExportMarkdownResponse {
  book_id?: string
  filename?: string
  markdown: string
  highlights_count?: number
  ai_conversations_count?: number
}

export interface SyncLifeOsResponse {
  ok?: boolean
  success?: boolean
  synced?: boolean
  remote_delivered?: boolean
  lifeos_online?: boolean
  endpoint?: string
  note_id?: string
  exported_at?: string
  synced_at?: string
  target?: string
  cards_created?: number
  highlights_count?: number
  conversations_count?: number
  summary?: string
  error?: string
}
