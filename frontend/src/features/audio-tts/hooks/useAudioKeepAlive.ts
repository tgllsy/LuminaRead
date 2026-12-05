import { useEffect, useRef, type RefObject } from 'react'
import { hasAnyPlayingDeckAudio, stopAllRegisteredDeckAudios } from '../helpers/gaplessAudioDeck'

export function useAudioKeepAlive(
  ttsPlaying: boolean,
  ttsPaused: boolean,
  audioElRef: RefObject<HTMLAudioElement | null>,
  audioCtxRef: RefObject<AudioContext | null>
) {
  const wakeLockRef = useRef<WakeLockSentinel | null>(null)
  const keepAliveCtxRef = useRef<AudioContext | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    let isCancelled = false
    const shouldKeepAlive = ttsPlaying && !ttsPaused

    if (shouldKeepAlive) {
      // 1. Maintain hardware audio session pipeline via Web Audio to prevent mobile background session drop
      if (!keepAliveCtxRef.current) {
        try {
          const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
          if (AudioContextClass) {
            const ctx = new AudioContextClass()
            const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
            const source = ctx.createBufferSource()
            source.buffer = buffer
            source.loop = true
            const gain = ctx.createGain()
            gain.gain.value = 0.00001
            source.connect(gain)
            gain.connect(ctx.destination)
            source.start(0)
            keepAliveCtxRef.current = ctx
          }
        } catch {
          // Web Audio not supported or restricted
        }
      } else if (keepAliveCtxRef.current.state === 'suspended') {
        keepAliveCtxRef.current.resume().catch(() => {})
      }

      // 2. Request screen wake lock for foreground reading
      if ('wakeLock' in navigator && !wakeLockRef.current) {
        navigator.wakeLock.request('screen').then((lock) => {
          if (isCancelled) {
            lock.release?.().catch(() => {})
            return
          }
          wakeLockRef.current = lock
        }).catch(() => {})
      }
    } else {
      if (keepAliveCtxRef.current && keepAliveCtxRef.current.state === 'running') {
        keepAliveCtxRef.current.suspend().catch(() => {})
      }
      if (wakeLockRef.current) {
        wakeLockRef.current.release?.().catch(() => {})
        wakeLockRef.current = null
      }
    }

    let lastWakeResumeAt = 0
    const handleVisibility = () => {
      if (isCancelled || !shouldKeepAlive) return
      if (document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastWakeResumeAt < 400) return
      lastWakeResumeAt = now

      if ('wakeLock' in navigator && !wakeLockRef.current) {
        navigator.wakeLock.request('screen').then((lock) => {
          if (isCancelled) {
            lock.release?.().catch(() => {})
            return
          }
          wakeLockRef.current = lock
        }).catch(() => {})
      }
      if (keepAliveCtxRef.current?.state === 'suspended') {
        keepAliveCtxRef.current.resume().catch(() => {})
      }
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {})
      }
      // Guard against mobile screen-wake double playback: never resume if any deck or WebSpeech is already playing
      const speechBusy = typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking
      const activeAudio = audioElRef.current
      if (
        !speechBusy &&
        !hasAnyPlayingDeckAudio() &&
        activeAudio?.src &&
        activeAudio.src !== window.location.href &&
        activeAudio.paused &&
        !activeAudio.ended &&
        activeAudio.readyState >= 2 &&
        activeAudio.currentTime > 0
      ) {
        stopAllRegisteredDeckAudios(activeAudio)
        activeAudio.play().catch(() => {})
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pageshow', handleVisibility)
    return () => {
      isCancelled = true
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pageshow', handleVisibility)
    }
  }, [ttsPlaying, ttsPaused, audioElRef, audioCtxRef])

  useEffect(() => {
    return () => {
      try {
        keepAliveCtxRef.current?.close()
      } catch {
        // ignore
      }
      keepAliveCtxRef.current = null
      wakeLockRef.current?.release?.().catch(() => {})
      wakeLockRef.current = null
    }
  }, [])
}
