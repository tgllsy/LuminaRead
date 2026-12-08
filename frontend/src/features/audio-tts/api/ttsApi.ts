import { apiClient } from '../../../shared/api'
import type { VoicesApiResponse, SynthesizeSpeechResponse } from '../types'
import { cleanTtsTextPreservingQuotes } from '../helpers/textSanitizer'

export const fetchVoicesApi = () => apiClient.get<VoicesApiResponse>('/api/tts/voices')

export async function synthesizeSpeech(
  text: string,
  voice: string,
  rate = 1.0,
  dialogueVoice?: string,
  signal?: AbortSignal
): Promise<SynthesizeSpeechResponse> {
  const normalized = cleanTtsTextPreservingQuotes(text)
  const res = await apiClient.post<Response>(
    '/api/tts/speak',
    { text: normalized, voice, dialogue_voice: dialogueVoice, rate },
    { rawResponse: true, timeoutMs: 30000, headers: { Accept: 'audio/mpeg, application/json' }, signal }
  )
  const contentType = res.headers.get('Content-Type') || ''
  if (contentType.includes('application/json')) {
    const json = await res.json()
    if (!json?.audio_url) throw new Error(json?.error || 'Invalid TTS JSON response')
    const audioRes = await apiClient.get<Response>(json.audio_url, {
      rawResponse: true,
      timeoutMs: 30000,
      headers: { Accept: 'audio/mpeg' },
    })
    const blob = await audioRes.blob()
    if (blob.size < 100) throw new Error('Empty TTS audio blob')
    return {
      blob,
      cacheHit: Boolean(json.cached),
      durationMs: Math.round(Number(json.duration_ms || (json.duration_estimate_sec || 8) * 1000)),
      engine: String(json.engine || 'edge-neural'),
    }
  }
  const blob = await res.blob()
  if (blob.size < 100) throw new Error('Empty TTS audio blob')
  return {
    blob,
    cacheHit: res.headers.get('X-TTS-Cache') === 'HIT',
    durationMs: Number(res.headers.get('X-TTS-Duration-Ms') || 0) || Math.round(blob.size / 6),
    engine: res.headers.get('X-TTS-Engine') || 'edge-neural',
  }
}

export async function updateReadingProgress(
  bookId: string,
  payload: { chapter_index: number; scroll_offset: number; percentage: number; reading_seconds_delta?: number }
): Promise<unknown> {
  if (!bookId) return {}
  return apiClient.put(`/api/books/${encodeURIComponent(bookId)}/progress`, payload)
}
