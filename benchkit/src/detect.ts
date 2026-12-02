// Guess what a pasted string or dropped file is, and which tools fit it.
import { parseCron } from './lib/misc'

export interface Suggestion {
  tool: string
  why: string
}

export function detectText(raw: string): Suggestion[] {
  const s = raw.trim()
  const out: Suggestion[] = []
  if (!s) return out
  const add = (tool: string, why: string) => out.some((o) => o.tool === tool) || out.push({ tool, why })
  const oneLine = !s.includes('\n')

  if (/^(Bearer\s+)?eyJ[\w-]+\.eyJ[\w-]+\.[\w-]*$/i.test(s)) add('jwt-decode', 'Looks like a JSON Web Token')
  if (/^[[{]/.test(s) || /^"(?:[^"\\]|\\.)*"$/.test(s)) {
    try {
      const v = JSON.parse(s)
      add('json-format', 'Valid JSON')
      if (v && typeof v === 'object') {
        add('json-ts', 'Valid JSON')
        add('json-yaml', 'Valid JSON')
        if (Array.isArray(v) && v.length && v.every((r) => r && typeof r === 'object' && !Array.isArray(r))) add('json-csv', 'A JSON array of objects')
      }
    } catch {
      add('json-format', 'Looks like JSON with a syntax error')
    }
  }
  if (oneLine) {
    if (/^\d{10}$|^\d{13}$/.test(s)) add('timestamp', 'Looks like a Unix timestamp')
    else if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(s)) add('timestamp', 'Looks like a date')
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) add('uuid', 'Looks like a UUID')
    if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) || /^(rgb|hsl)a?\(.+\)$/i.test(s)) add('color', 'Looks like a colour')
    if (/^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(s)) add('url-parse', 'Looks like a URL')
    if (/%[0-9a-f]{2}/i.test(s)) add('url-encode', 'Contains percent-encoding')
    if (/^[0-7]{3}$/.test(s) || /^[-d]?([r-][w-][x-]){3}$/.test(s)) add('chmod', 'Looks like file permissions')
    if (/^(0x[0-9a-f]+|0b[01]+|0o[0-7]+)$/i.test(s)) add('number-base', 'Looks like a number in another base')
    if (/^@(yearly|annually|monthly|weekly|daily|midnight|hourly)$/i.test(s) || (s.split(/\s+/).length === 5 && /^[\d*/,\-a-z\s]+$/i.test(s) && /[\d*]/.test(s))) {
      try {
        parseCron(s)
        add('cron', 'Looks like a cron schedule')
      } catch {
        /* not cron */
      }
    }
    if (/^\d{3}$/.test(s) && +s >= 100 && +s < 600) add('http-status', 'Could be an HTTP status code')
    if (/^[A-Za-z0-9+/_-]{16,}={0,2}$/.test(s) && s.length % 4 !== 1 && !/^[0-9a-f]+$/i.test(s)) add('base64', 'Could be Base64')
    if (/&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(s)) add('html-entities', 'Contains HTML entities')
  } else {
    const lines = s.split(/\r?\n/)
    const commas = lines.slice(0, 5).map((l) => l.split(',').length)
    if (!out.length && commas[0] > 1 && commas.every((c) => c === commas[0])) add('json-csv', 'Looks like CSV')
    if (!out.length && /^[\w"'-]+:\s/m.test(s) && !/[{};]\s*$/m.test(lines[0])) add('json-yaml', 'Looks like YAML')
    if (/&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(s)) add('html-entities', 'Contains HTML entities')
    add('lines', 'Several lines of text')
    add('diff', 'Several lines of text')
  }
  if (!out.some((o) => ['json-format', 'jwt-decode'].includes(o.tool))) {
    add('text-stats', 'Plain text')
    if (oneLine && s.length <= 80) add('case-convert', 'Short text')
    add('hash', 'Any text can be hashed')
    if (!out.some((o) => o.tool === 'base64')) add('base64', 'Any text can be encoded')
  }
  return out.slice(0, 6)
}

const TEXT_EXT = /\.(txt|md|log|json|ya?ml|csv|tsv|xml|html?|css|jsx?|tsx?|py|rb|go|rs|java|c|h|cpp|sh|sql|toml|ini|env|conf)$/i

export function isTextFile(file: { name: string; type: string; size: number }): boolean {
  return file.size <= 5_000_000 && (file.type.startsWith('text/') || /json|xml|yaml|javascript/.test(file.type) || TEXT_EXT.test(file.name))
}

export function detectFile(file: { name: string; type: string; size: number }, text?: string): Suggestion[] {
  const out: Suggestion[] = []
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (text !== undefined) {
    if (ext === 'csv') out.push({ tool: 'json-csv', why: 'CSV file' })
    if (ext === 'yaml' || ext === 'yml') out.push({ tool: 'json-yaml', why: 'YAML file' })
    for (const s of detectText(text)) if (!out.some((o) => o.tool === s.tool) && s.tool !== 'hash' && s.tool !== 'base64') out.push(s)
  }
  out.push({ tool: 'hash', why: 'Checksum of the file' }, { tool: 'base64', why: 'Encode the file as Base64' })
  return out.slice(0, 6)
}
