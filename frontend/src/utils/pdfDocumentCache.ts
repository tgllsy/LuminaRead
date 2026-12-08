import type { PDFDocumentProxy } from 'pdfjs-dist'

const MAX_CACHED_DOCS = 2
const docCache = new Map<string, Promise<PDFDocumentProxy>>()
let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null

async function loadPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([lib, workerMod]) => {
      if (typeof window !== 'undefined' && lib.GlobalWorkerOptions) {
        try { lib.GlobalWorkerOptions.workerSrc = workerMod.default } catch {}
      }
      return lib
    })
  }
  return pdfjsPromise
}

function destroyDocPromise(promise: Promise<PDFDocumentProxy>) {
  promise.then((doc) => { try { doc.destroy() } catch {} }).catch(() => {})
}

export function getPdfDocument(bookId: string): Promise<PDFDocumentProxy> {
  const existing = docCache.get(bookId)
  if (existing) {
    docCache.delete(bookId)
    docCache.set(bookId, existing)
    return existing
  }

  while (docCache.size >= MAX_CACHED_DOCS) {
    const oldestKey = docCache.keys().next().value
    if (!oldestKey) break
    const oldestPromise = docCache.get(oldestKey)
    docCache.delete(oldestKey)
    if (oldestPromise) destroyDocPromise(oldestPromise)
  }

  const fileUrl = typeof window !== 'undefined'
    ? new URL(`/api/books/${encodeURIComponent(bookId)}/file`, window.location.origin).href
    : `/api/books/${encodeURIComponent(bookId)}/file`
  const cMapUrl = typeof window !== 'undefined'
    ? new URL('/cmaps/', window.location.origin).href
    : '/cmaps/'

  const cached = loadPdfJs()
    .then((pdfjsLib) =>
      pdfjsLib.getDocument({
        url: fileUrl,
        cMapUrl,
        cMapPacked: true,
        enableXfa: false,
        isEvalSupported: false,
        disableAutoFetch: true,
        disableStream: false,
        disableRange: false,
      }).promise
    )
    .catch((err) => {
      docCache.delete(bookId)
      throw err
    })

  docCache.set(bookId, cached)
  return cached
}

export function clearPdfDocumentCache(bookId?: string) {
  if (bookId) {
    const p = docCache.get(bookId)
    docCache.delete(bookId)
    if (p) destroyDocPromise(p)
  } else {
    for (const p of docCache.values()) destroyDocPromise(p)
    docCache.clear()
  }
}
