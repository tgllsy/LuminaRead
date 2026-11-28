/**
 * Inversion-of-control bridge allowing navigation stores to request halting
 * active local TTS playback without depending on `features/audio-tts`.
 */
type StopTtsHandler = (reason?: string) => void

let stopHandler: StopTtsHandler | null = null

export function registerTtsStopHandler(handler: StopTtsHandler): void {
  stopHandler = handler
}

export function requestStopLocalTts(reason?: string): void {
  stopHandler?.(reason)
}
