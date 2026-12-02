// Pure text helpers: encoding, case conversion, line operations, statistics.

const enc = new TextEncoder()
const dec = new TextDecoder('utf-8', { fatal: true })

export function bytesToBase64(bytes: Uint8Array, urlSafe = false): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  const b64 = btoa(bin)
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64
}

export function base64ToBytes(input: string): Uint8Array {
  let s = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (!s) return new Uint8Array()
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new Error('Not valid Base64: found a character outside A-Z, a-z, 0-9, +, / and =.')
  s = s.replace(/=+$/, '')
  if (s.length % 4 === 1) throw new Error('Not valid Base64: the length is wrong (one character too many or too few).')
  s += '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export const base64Encode = (text: string, urlSafe = false) => bytesToBase64(enc.encode(text), urlSafe)

export function base64Decode(input: string): string {
  const bytes = base64ToBytes(input)
  try {
    return dec.decode(bytes)
  } catch {
    throw new Error(`Decoded ${bytes.length} bytes, but they are not UTF-8 text (probably a binary file).`)
  }
}

export function urlEncode(text: string, whole: boolean): string {
  return whole ? encodeURI(text) : encodeURIComponent(text)
}

export function urlDecode(text: string): string {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '))
  } catch {
    throw new Error('Not valid percent-encoding: a % is not followed by two hex digits, or the bytes are not UTF-8.')
  }
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™',
  hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', euro: '€',
  pound: '£', yen: '¥', cent: '¢', deg: '°', times: '×', divide: '÷', larr: '←', rarr: '→', middot: '·',
}

export function htmlEncode(text: string, allNonAscii = false): string {
  let out = text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
  if (allNonAscii) out = out.replace(/[\u0080-\u{10ffff}]/gu, (c) => `&#${c.codePointAt(0)};`)
  return out
}

export function htmlDecode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, body: string) => {
    if (body[0] === '#') {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m
    }
    return NAMED[body] ?? m
  })
}

/** Split an identifier or phrase into lowercase words: fooBar, foo_bar, "Foo bar", HTTPServer. */
export function splitWords(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase())
}

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)

export function convertCases(text: string): { label: string; value: string }[] {
  const w = splitWords(text)
  return [
    { label: 'camelCase', value: w.map((x, i) => (i ? cap(x) : x)).join('') },
    { label: 'PascalCase', value: w.map(cap).join('') },
    { label: 'snake_case', value: w.join('_') },
    { label: 'kebab-case', value: w.join('-') },
    { label: 'CONSTANT_CASE', value: w.join('_').toUpperCase() },
    { label: 'dot.case', value: w.join('.') },
    { label: 'Title Case', value: w.map(cap).join(' ') },
    { label: 'Sentence case', value: cap(w.join(' ')) },
    { label: 'lowercase', value: text.toLowerCase() },
    { label: 'UPPERCASE', value: text.toUpperCase() },
  ]
}

export interface LineOpts {
  sort: 'none' | 'asc' | 'desc' | 'natural' | 'length'
  dedupe: boolean
  trim: boolean
  dropEmpty: boolean
  reverse: boolean
}

export function transformLines(text: string, o: LineOpts): string {
  let lines = text.split(/\r?\n/)
  if (o.trim) lines = lines.map((l) => l.trim())
  if (o.dropEmpty) lines = lines.filter((l) => l.trim() !== '')
  if (o.dedupe) lines = [...new Set(lines)]
  if (o.sort === 'asc') lines.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  if (o.sort === 'desc') lines.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
  if (o.sort === 'natural') lines.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
  if (o.sort === 'length') lines.sort((a, b) => a.length - b.length)
  if (o.reverse) lines.reverse()
  return lines.join('\n')
}

export function textStats(text: string) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  return {
    characters: [...text].length,
    'characters without spaces': [...text.replace(/\s/g, '')].length,
    words,
    lines: text ? text.split(/\r?\n/).length : 0,
    sentences: (text.match(/[^.!?\s][^.!?]*[.!?]+/g) ?? []).length,
    'bytes (UTF-8)': enc.encode(text).length,
    'reading time': words ? `${Math.max(1, Math.round(words / 230))} min` : '0 min',
  }
}

const LOREM =
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ')

export function lorem(count: number, unit: 'words' | 'sentences' | 'paragraphs', rand: () => number = Math.random): string {
  const word = () => LOREM[Math.floor(rand() * LOREM.length)]
  const sentence = () => {
    const n = 6 + Math.floor(rand() * 9)
    const ws = Array.from({ length: n }, word)
    return cap(ws.join(' ')) + '.'
  }
  const paragraph = () => Array.from({ length: 3 + Math.floor(rand() * 4) }, sentence).join(' ')
  count = Math.max(1, Math.min(count, 500))
  if (unit === 'words') return Array.from({ length: count }, (_, i) => LOREM[i] ?? word()).join(' ')
  if (unit === 'sentences') return Array.from({ length: count }, sentence).join(' ')
  return Array.from({ length: count }, paragraph).join('\n\n')
}
