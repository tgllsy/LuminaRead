import { useRef, useEffect, useCallback } from 'react'
import type { CachedAudioBlob } from '../types'
import { synthesizeSpeech } from '../api/ttsApi'
import { getCachedAudioBlob, putCachedAudioBlob } from '../helpers/ttsAudioStorage'

export function useTtsSynthesis() {
  const blobCacheRef = useRef<Map<string, CachedAudioBlob>>(new Map())
  const inflightRef = useRef<Map<string, Promise<CachedAudioBlob>>>(new Map())
  const genRef = useRef(0)
  const unmountedRef = useRef(false)

  const fetchNeuralAudio = useCallback(async (text: string, voice: string): Promise<CachedAudioBlob> => {
    const norm = text.replace(/\s+/g, ' ').trim()
    const key = `${voice}::${norm}`
    const cached = blobCacheRef.current.get(key)
    if (cached) return { ...cached, cacheHit: true }
    const existing = inflightRef.current.get(key)
    if (existing) return existing

    const putLru = (entry: CachedAudioBlob) => {
      if (blobCacheRef.current.size >= 48) {
        const oldest = blobCacheRef.current.keys().next().value
        if (oldest) {
          const oldUrl = blobCacheRef.current.get(oldest)?.blobUrl
          if (oldUrl) setTimeout(() => { try { URL.revokeObjectURL(oldUrl) } catch {} }, 30000)
          blobCacheRef.current.delete(oldest)
        }
      }
      blobCacheRef.current.set(key, entry)
    }

    const reqGen = genRef.current
    const p = (async () => {
      const idbBlob = await getCachedAudioBlob(key)
      if (idbBlob) {
        if (unmountedRef.current || reqGen !== genRef.current) throw new DOMException('Aborted', 'AbortError')
        const entry: CachedAudioBlob = {
          blobUrl: URL.createObjectURL(idbBlob), cacheHit: true,
          durationMs: Math.max(800, norm.length * 180), engine: 'edge-neural', voice,
        }
        putLru(entry)
        return entry
      }
      const resp = await synthesizeSpeech(norm, voice, 1.0)
      putCachedAudioBlob(key, resp.blob).catch(() => {})
      if (unmountedRef.current || reqGen !== genRef.current) throw new DOMException('Aborted', 'AbortError')
      const entry: CachedAudioBlob = {
        blobUrl: URL.createObjectURL(resp.blob), cacheHit: resp.cacheHit,
        durationMs: resp.durationMs, engine: resp.engine, voice,
      }
      putLru(entry)
      return entry
    })()
    inflightRef.current.set(key, p)
    try { return await p } finally { inflightRef.current.delete(key) }
  }, [])

  const prefetchParagraph = useCallback((text: string, voice: string) => {
    if (text.trim()) fetchNeuralAudio(text, voice).catch(() => {})
  }, [fetchNeuralAudio])

  const hasCachedAudio = useCallback((text: string, voice: string) => {
    return blobCacheRef.current.has(`${voice}::${text.replace(/\s+/g, ' ').trim()}`)
  }, [])

  const abortInflight = useCallback(() => {
    genRef.current += 1
    inflightRef.current.clear()
  }, [])

  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      genRef.current += 1
      for (const item of blobCacheRef.current.values()) { try { URL.revokeObjectURL(item.blobUrl) } catch {} }
      blobCacheRef.current.clear()
      inflightRef.current.clear()
    }
  }, [])

  return { fetchNeuralAudio, prefetchParagraph, hasCachedAudio, abortInflight }
}
