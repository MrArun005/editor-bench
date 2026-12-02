// Pure helpers: time, cron, number bases, permissions, colour, generators.

// ---- Timestamps ----

export function parseTime(input: string): Date {
  const s = input.trim()
  if (!s) throw new Error('Enter a Unix timestamp or a date, like 1767225600 or 2026-01-01T00:00:00Z.')
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s)
    const digits = s.replace(/^-/, '').split('.')[0].length
    // 11+ digits is milliseconds (seconds stay 10 digits until the year 2286); 14+ is micro/nanoseconds.
    const ms = digits >= 17 ? n / 1e6 : digits >= 14 ? n / 1e3 : digits >= 11 ? n : n * 1000
    const d = new Date(ms)
    if (isNaN(d.getTime())) throw new Error('That number is out of range for a date.')
    return d
  }
  const d = new Date(s)
  if (isNaN(d.getTime())) throw new Error('Could not read that as a date. Try ISO 8601, like 2026-01-01T00:00:00Z.')
  return d
}

export function relativeTime(d: Date, now = new Date()): string {
  const diff = (d.getTime() - now.getTime()) / 1000
  const abs = Math.abs(diff)
  const units: [number, string][] = [[31557600, 'year'], [2629800, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']]
  if (abs < 1) return 'now'
  for (const [secs, name] of units) {
    if (abs >= secs) {
      const n = Math.floor(abs / secs)
      return diff < 0 ? `${n} ${name}${n > 1 ? 's' : ''} ago` : `in ${n} ${name}${n > 1 ? 's' : ''}`
    }
  }
  return 'now'
}

// ---- Cron (5 fields: minute hour day-of-month month day-of-week) ----

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: MONTHS, base: 1 },
  { name: 'day of week', min: 0, max: 7, names: DAYS, base: 0 },
]
const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
}

export interface Cron {
  sets: number[][] // sorted allowed values per field; day of week normalised to 0-6
  any: boolean[] // field was "*"
  raw: string[]
}

export function parseCron(expr: string): Cron {
  const text = MACROS[expr.trim().toLowerCase()] ?? expr.trim()
  const raw = text.split(/\s+/)
  if (raw.length !== 5) throw new Error(`Cron needs 5 fields (minute hour day-of-month month day-of-week). This has ${raw[0] ? raw.length : 0}.`)
  const sets = raw.map((field, i) => {
    const f = FIELDS[i]
    const num = (s: string) => {
      const idx = f.names?.indexOf(s.toLowerCase()) ?? -1
      const n = idx >= 0 ? idx + (f.base ?? 0) : /^\d+$/.test(s) ? Number(s) : NaN
      if (isNaN(n) || n < f.min || n > f.max) throw new Error(`"${s}" is not a valid ${f.name} (allowed ${f.min}-${f.max}).`)
      return n
    }
    const out = new Set<number>()
    for (const part of field.split(',')) {
      const [range, stepStr] = part.split('/')
      const step = stepStr === undefined ? 1 : Number(stepStr)
      if (!Number.isInteger(step) || step < 1) throw new Error(`"${part}" has a bad step in the ${f.name} field.`)
      let lo: number, hi: number
      if (range === '*') [lo, hi] = [f.min, i === 4 ? 6 : f.max]
      else if (range.includes('-')) {
        const [a, b] = range.split('-')
        ;[lo, hi] = [num(a), num(b)]
        if (lo > hi) throw new Error(`Range "${range}" in the ${f.name} field runs backwards.`)
      } else {
        lo = num(range)
        hi = stepStr === undefined ? lo : i === 4 ? 6 : f.max
      }
      for (let v = lo; v <= hi; v += step) out.add(i === 4 ? v % 7 : v)
    }
    return [...out].sort((a, b) => a - b)
  })
  return { sets, any: raw.map((r) => r === '*'), raw }
}

export function cronMatches(c: Cron, d: Date): boolean {
  const [mi, h, dom, mo, dow] = c.sets
  if (!mi.includes(d.getMinutes()) || !h.includes(d.getHours()) || !mo.includes(d.getMonth() + 1)) return false
  const domOk = dom.includes(d.getDate())
  const dowOk = dow.includes(d.getDay())
  // Standard cron: when both day fields are restricted, either one matching is enough.
  return c.any[2] || c.any[4] ? domOk && dowOk : domOk || dowOk
}

export function cronNext(c: Cron, from: Date, count = 5): Date[] {
  const out: Date[] = []
  const d = new Date(from)
  d.setSeconds(0, 0)
  d.setMinutes(d.getMinutes() + 1)
  const limit = from.getTime() + 5 * 366 * 86400000
  while (out.length < count && d.getTime() < limit) {
    if (!c.sets[3].includes(d.getMonth() + 1)) {
      d.setMonth(d.getMonth() + 1, 1)
      d.setHours(0, 0, 0, 0)
    } else if (!c.sets[1].includes(d.getHours())) {
      d.setHours(d.getHours() + 1, 0, 0, 0)
    } else {
      if (cronMatches(c, d)) out.push(new Date(d))
      d.setMinutes(d.getMinutes() + 1)
    }
  }
  return out
}

const pad = (n: number) => String(n).padStart(2, '0')
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1])
const stepOf = (raw: string) => /^\*\/(\d+)$/.exec(raw)?.[1]

export function describeCron(c: Cron): string {
  const [mi, h] = c.sets
  const [rMi, rH] = c.raw
  let time: string
  if (c.any[0] && c.any[1]) time = 'Every minute'
  else if (stepOf(rMi) && c.any[1]) time = `Every ${stepOf(rMi)} minutes`
  else if (mi.length === 1 && c.any[1]) time = mi[0] === 0 ? 'Every hour, on the hour' : `Every hour at minute ${mi[0]}`
  else if (mi.length === 1 && stepOf(rH)) time = `Every ${stepOf(rH)} hours at minute ${mi[0]}`
  else if (mi.length * h.length <= 6) time = 'At ' + list(h.flatMap((hh) => mi.map((mm) => `${pad(hh)}:${pad(mm)}`)))
  else {
    const mPart = c.any[0] ? 'Every minute' : stepOf(rMi) ? `Every ${stepOf(rMi)} minutes` : `At minute ${list(mi.map(String))}`
    const hPart = c.any[1] ? '' : stepOf(rH) ? ` of every ${stepOf(rH)}th hour` : ` during hour ${list(h.map(pad))}`
    time = mPart + hPart
  }
  const dom = c.any[2] ? '' : `on day ${list(c.sets[2].map(String))} of the month`
  const dow = c.any[4] ? '' : `on ${list(c.sets[4].map((d) => DAY_NAMES[d]))}`
  const days = dom && dow ? `${dom} or ${dow}` : dom || dow
  const month = c.any[3] ? '' : `in ${list(c.sets[3].map((m) => MONTH_NAMES[m - 1]))}`
  return [time, days, month].filter(Boolean).join(', ') + '.'
}

// ---- Number bases ----

export function parseInteger(input: string, base: number | 'auto'): bigint {
  let s = input.trim().replace(/[_\s,]/g, '').toLowerCase()
  if (!s) throw new Error('Enter a whole number, like 255, 0xff or 0b1111.')
  const neg = s.startsWith('-')
  if (neg) s = s.slice(1)
  let b = base === 'auto' ? 10 : base
  const prefix = { '0x': 16, '0b': 2, '0o': 8 }[s.slice(0, 2)]
  if (prefix && (base === 'auto' || base === prefix)) {
    b = prefix
    s = s.slice(2)
  }
  const digits = '0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, b)
  if (!s || [...s].some((ch) => !digits.includes(ch))) throw new Error(`"${input.trim()}" is not a whole number in base ${b}.`)
  let n = 0n
  for (const ch of s) n = n * BigInt(b) + BigInt(digits.indexOf(ch))
  return neg ? -n : n
}

// ---- chmod ----

export function octalToSymbolic(octal: string): string {
  if (!/^[0-7]{3}$/.test(octal)) throw new Error('Use three octal digits, like 755.')
  return [...octal].map((d) => ((+d & 4 ? 'r' : '-') + (+d & 2 ? 'w' : '-') + (+d & 1 ? 'x' : '-'))).join('')
}

export function symbolicToOctal(sym: string): string {
  const s = sym.trim().replace(/^[-dl]/, (m) => (sym.trim().length === 10 ? '' : m))
  if (!/^([r-][w-][x-]){3}$/.test(s)) throw new Error('Use nine characters, like rwxr-xr-x.')
  return [0, 3, 6].map((i) => (s[i] === 'r' ? 4 : 0) + (s[i + 1] === 'w' ? 2 : 0) + (s[i + 2] === 'x' ? 1 : 0)).join('')
}

// ---- Colour ----

export interface Rgb { r: number; g: number; b: number; a: number }

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

export function parseColor(input: string): Rgb {
  const s = input.trim().toLowerCase()
  const hex = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s)
  if (hex) {
    let h = hex[1]
    if (h.length <= 4) h = [...h].map((c) => c + c).join('')
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 }
  }
  const fn = /^(rgba?|hsla?)\(([^)]+)\)$/.exec(s)
  if (fn) {
    const p = fn[2].split(/[\s,/]+/).filter(Boolean)
    const num = (x: string, scale = 1) => (x.endsWith('%') ? (parseFloat(x) / 100) * scale : parseFloat(x))
    if (p.length >= 3 && p.every((x) => !isNaN(parseFloat(x)))) {
      const a = p[3] === undefined ? 1 : Math.max(0, Math.min(1, num(p[3])))
      if (fn[1].startsWith('rgb')) {
        const c = (x: string) => Math.max(0, Math.min(255, num(x, 255)))
        return { r: c(p[0]), g: c(p[1]), b: c(p[2]), a }
      }
      const [r, g, b] = hslToRgb(((parseFloat(p[0]) % 360) + 360) % 360, num(p[1] + (p[1].endsWith('%') ? '' : '%')), num(p[2] + (p[2].endsWith('%') ? '' : '%')))
      return { r, g, b, a }
    }
  }
  throw new Error('Could not read that colour. Try #2f5bea, rgb(47 91 234) or hsl(226 82% 55%).')
}

const r1 = (n: number, d = 0) => Number(n.toFixed(d))
const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)

export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

export function colorFormats(c: Rgb): { label: string; value: string }[] {
  const [r, g, b] = [c.r, c.g, c.b].map((x) => Math.round(x))
  const alpha = c.a < 1
  const hex = '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('') + (alpha ? Math.round(c.a * 255).toString(16).padStart(2, '0') : '')
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  let h = 0
  if (d) {
    if (max === r / 255) h = ((g - b) / 255 / d) % 6
    else if (max === g / 255) h = (b - r) / 255 / d + 2
    else h = (r - g) / 255 / d + 4
    h = (h * 60 + 360) % 360
  }
  const [lr, lg, lb] = [lin(c.r), lin(c.g), lin(c.b)]
  const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_
  const C = Math.hypot(A, B)
  const H = C < 0.0005 ? 0 : (Math.atan2(B, A) * 180) / Math.PI
  const a = alpha ? ` / ${r1(c.a, 2)}` : ''
  return [
    { label: 'HEX', value: hex },
    { label: 'RGB', value: `rgb(${r} ${g} ${b}${a})` },
    { label: 'HSL', value: `hsl(${r1(h)} ${r1(s * 100)}% ${r1(l * 100)}%${a})` },
    { label: 'OKLCH', value: `oklch(${r1(L * 100, 1)}% ${r1(C, 3)} ${r1((H + 360) % 360, 1)}${a})` },
  ]
}

// ---- Generators ----

export function uuidV7(now = Date.now(), rand: Uint8Array = crypto.getRandomValues(new Uint8Array(10))): string {
  const b = new Uint8Array(16)
  let t = BigInt(now)
  for (let i = 5; i >= 0; i--) {
    b[i] = Number(t & 0xffn)
    t >>= 8n
  }
  b.set(rand, 6)
  b[6] = (b[6] & 0x0f) | 0x70
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export const CHARSETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?',
}

export function password(length: number, sets: (keyof typeof CHARSETS)[], noLookalikes = false): string {
  let pool = sets.map((s) => CHARSETS[s]).join('')
  if (noLookalikes) pool = pool.replace(/[0OoIl1|]/g, '')
  if (!pool) throw new Error('Pick at least one kind of character.')
  const out: string[] = []
  const limit = Math.floor(0x100000000 / pool.length) * pool.length
  const buf = new Uint32Array(1)
  while (out.length < length) {
    crypto.getRandomValues(buf)
    if (buf[0] < limit) out.push(pool[buf[0] % pool.length]) // rejection sampling: no modulo bias
  }
  return out.join('')
}

export function passwordBits(length: number, sets: (keyof typeof CHARSETS)[], noLookalikes = false): number {
  let pool = sets.map((s) => CHARSETS[s]).join('')
  if (noLookalikes) pool = pool.replace(/[0OoIl1|]/g, '')
  return pool ? Math.round(length * Math.log2(pool.length)) : 0
}

export async function digestHex(algo: string, data: Uint8Array): Promise<string> {
  const buf = await crypto.subtle.digest(algo, data as BufferSource)
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
