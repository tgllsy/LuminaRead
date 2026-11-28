import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import { AppError } from '../src/shared/api/errors.ts'
import {
  STORAGE_KEYS,
  getBookTtsCheckpointKey,
  readStorageJson,
  writeStorageJson,
  removeStorageKey,
} from '../src/shared/storage/safeStorage.ts'
import {
  cleanTtsSpokenText,
  cleanTtsTextPreservingQuotes,
} from '../src/features/audio-tts/helpers/textSanitizer.ts'
import {
  parseTableMarker,
  parsePoetryMarker,
  parseBlockquoteMarker,
} from '../src/shared/helpers/publicationMarkerHelpers.ts'
import {
  registerTtsStopHandler,
  requestStopLocalTts,
} from '../src/stores/ttsStopBridge.ts'
import {
  normalizeCitationKey,
  isRefDividerParagraph,
  parseFootnoteDefinition,
  classifyParagraphTypography,
} from '../src/shared/helpers/citationFootnoteHelpers.ts'

describe('shared/api/errors (AppError)', () => {
  it('classifies HTTP status codes into canonical error categories', () => {
    assert.equal(AppError.fromHttp(400, 'Bad').category, 'SERVER')
    assert.equal(AppError.fromHttp(401, 'Auth').category, 'UNAUTHORIZED')
    assert.equal(AppError.fromHttp(403, 'Forbidden').category, 'UNAUTHORIZED')
    assert.equal(AppError.fromHttp(404, 'Missing').category, 'NOT_FOUND')
    assert.equal(AppError.fromHttp(500, 'Boom').category, 'SERVER')
    assert.equal(AppError.timeout(5000).category, 'TIMEOUT')
    assert.equal(AppError.parse(new Error('bad json')).category, 'PARSE')
    assert.equal(AppError.isAppError(AppError.network(new Error('offline'))), true)
    assert.equal(AppError.isAppError(new Error('plain')), false)
  })
})

describe('shared/storage/safeStorage', () => {
  it('safely falls back when window/storage is unavailable (SSR/Node)', () => {
    assert.equal(STORAGE_KEYS.LAST_NAV_SESSION, 'luminaread_last_nav_session')
    assert.equal(getBookTtsCheckpointKey('b1'), 'luminaread_tts_book_b1')
    assert.deepEqual(readStorageJson('missing_key', { ok: true }), { ok: true })
    assert.doesNotThrow(() => writeStorageJson('missing_key', { a: 1 }))
    assert.doesNotThrow(() => removeStorageKey('missing_key'))
  })

  it('round-trips JSON with a mocked window.localStorage', () => {
    const store = new Map<string, string>()
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
    }
    ;(globalThis as unknown as { window?: unknown }).window = {
      localStorage: mockStorage,
      sessionStorage: mockStorage,
    }
    try {
      writeStorageJson('test_obj', { chapter: 3, bookId: 'bk_1' })
      assert.deepEqual(readStorageJson('test_obj', null), { chapter: 3, bookId: 'bk_1' })
      removeStorageKey('test_obj')
      assert.equal(readStorageJson('test_obj', null), null)
    } finally {
      delete (globalThis as unknown as { window?: unknown }).window
    }
  })
})

describe('stores/ttsStopBridge', () => {
  it('invokes registered stop handler with reason without feature coupling', () => {
    const calls: Array<string | undefined> = []
    registerTtsStopHandler((reason) => calls.push(reason))
    requestStopLocalTts('switched-book')
    assert.deepEqual(calls, ['switched-book'])
  })
})

describe('audio-tts/helpers/textSanitizer', () => {
  it('strips citations, markdown symbols, and quotes for single-voice TTS', () => {
    const cleaned = cleanTtsSpokenText('> “复杂性”[12] 是 **最大** 敌人^1^。')
    assert.equal(cleaned, '复杂性 是 最大 敌人 。')
  })

  it('preserves dialogue quotation marks for dual-role theater parsing', () => {
    const preserved = cleanTtsTextPreservingQuotes('她说：“今天天气不错”[3]。')
    assert.equal(preserved, '她说：“今天天气不错” 。')
  })
})

describe('shared/helpers/citationFootnoteHelpers', () => {
  it('normalizes circled numbers, brackets, and detects footnote definitions', () => {
    assert.equal(normalizeCitationKey('①'), '1')
    assert.equal(normalizeCitationKey('〔注12〕'), '12')
    assert.equal(isRefDividerParagraph('参考文献'), true)
    assert.equal(isRefDividerParagraph('这是一段普通正文叙述。'), false)

    const def = parseFootnoteDefinition('[1] John Ousterhout, A Philosophy of Software Design.')
    assert.ok(def)
    assert.equal(def?.key, '1')
    assert.deepEqual(classifyParagraphTypography('# 第一章 架构演进'), {
      style: 'heading_1',
      cleanText: '第一章 架构演进',
    })
    assert.equal(classifyParagraphTypography('> 引用段落内容').style, 'blockquote')
  })
})

describe('shared/helpers/publicationMarkerHelpers', () => {
  it('parses markdown table, poetry, and blockquote structures', () => {
    const tbl = parseTableMarker('| 列1 | 列2 |\n| --- | --- |\n| A | B |')
    assert.ok(tbl)
    assert.equal(tbl?.headers.length, 2)
    assert.equal(tbl?.rows.length, 1)

    const quote = parseBlockquoteMarker('> 知行合一\n—— 王阳明')
    assert.ok(quote)
    assert.equal(parsePoetryMarker('普通段落无换行'), null)
  })
})
