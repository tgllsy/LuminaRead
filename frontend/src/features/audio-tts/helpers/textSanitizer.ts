export const CITATION_STRIP_REGEX =
  /(〔(?:注)?\d{1,4}〕|\^?\[(?:(?:注)?\d{1,4}|[①-⑳])\]|【(?:注)?\d{1,4}】|[①-⑳⑴-⒇⒈-⒛]|\(注\d{1,4}\)|（注\d{1,4}）|\(\d{1,4}\)|（\d{1,4}）|\^\([^\)]+\)\^?|\^(?:\d{1,4}|\([^\)]+\)|\[\d+\])\^?|\^(?:[^^]+?)\^)/g

export function cleanTtsSpokenText(text: string): string {
  return text
    .replace(/^>+\s*/, '')
    .replace(CITATION_STRIP_REGEX, ' ')
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[“”‘’「」『』〝〞＂«»‹›"]/g, '')
    .replace(/(^|[^a-zA-Z])'|'([^a-zA-Z]|$)/g, '$1$2')
    .replace(/[><*#~^_\=\\·•【】|`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function cleanTtsTextPreservingQuotes(text: string): string {
  return text
    .replace(/^>+\s*/, '')
    .replace(CITATION_STRIP_REGEX, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rsquo;/g, '’')
    .replace(/&amp;/g, '&')
    .replace(/[><*#~^_\=\\·•【】|`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
