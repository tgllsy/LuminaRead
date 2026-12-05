import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createGaplessAudioDeckPool,
  hasAnyPlayingDeckAudio,
  stopAllRegisteredDeckAudios,
} from '../src/features/audio-tts/helpers/gaplessAudioDeck.ts'

class MockAudio {
  src = ''
  preload = ''
  playbackRate = 1
  paused = true
  ended = false
  onplay: (() => void) | null = null
  onpause: (() => void) | null = null
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  ontimeupdate: (() => void) | null = null
  onloadedmetadata: (() => void) | null = null
  setAttribute() {}
  removeAttribute(attr: string) {
    if (attr === 'src') this.src = ''
  }
  load() {}
  play() {
    this.paused = false
    return Promise.resolve()
  }
  pause() {
    this.paused = true
  }
}

test('gaplessAudioDeck enforces single-playing invariant and unregisters on destroy', () => {
  ;(globalThis as unknown as { Audio: typeof MockAudio }).Audio = MockAudio

  const pool = createGaplessAudioDeckPool()
  const deckA = pool.getActiveAudio() as unknown as MockAudio
  const deckB = pool.getStandbyAudio() as unknown as MockAudio

  deckA.src = 'blob:a'
  deckA.play()
  deckB.src = 'blob:b'
  deckB.play()
  assert.equal(hasAnyPlayingDeckAudio(), true)

  stopAllRegisteredDeckAudios(deckB as unknown as HTMLAudioElement)
  assert.equal(deckA.paused, true)
  assert.equal(deckA.src, '')
  assert.equal(deckB.paused, false)

  pool.destroy()
  assert.equal(hasAnyPlayingDeckAudio(), false)
})
