import type { CategoryId, Tool } from './ui'
import * as X from './tools/transforms'
import * as C from './tools/custom'

export const CATEGORIES: { id: CategoryId; name: string; blurb: string }[] = [
  { id: 'format', name: 'Format & convert', blurb: 'Tidy JSON and move data between JSON, YAML, CSV and TypeScript.' },
  { id: 'encode', name: 'Encode & decode', blurb: 'Base64, URLs, HTML entities and tokens.' },
  { id: 'generate', name: 'Generate', blurb: 'IDs, passwords, checksums and filler text.' },
  { id: 'text', name: 'Text', blurb: 'Compare, match, rename and count.' },
  { id: 'time', name: 'Time & numbers', blurb: 'Timestamps, schedules, bases and permissions.' },
  { id: 'web', name: 'Web', blurb: 'Colours, URLs and HTTP.' },
]

export const TOOLS: Tool[] = [
  { id: 'json-format', name: 'JSON formatter', desc: 'Format, minify and validate JSON, with the line of any syntax error.', cat: 'format', keywords: 'pretty print beautify lint validate minify', C: X.JsonFormat },
  { id: 'json-yaml', name: 'JSON ↔ YAML', desc: 'Convert between JSON and YAML in either direction.', cat: 'format', keywords: 'yml kubernetes config convert', C: X.JsonYaml },
  { id: 'json-csv', name: 'JSON ↔ CSV', desc: 'Turn an array of objects into CSV, or CSV rows into JSON.', cat: 'format', keywords: 'spreadsheet excel table convert', C: X.JsonCsv },
  { id: 'json-ts', name: 'JSON to TypeScript', desc: 'Infer TypeScript interfaces from a JSON sample.', cat: 'format', keywords: 'types interface schema generate', C: X.JsonTs },

  { id: 'base64', name: 'Base64', desc: 'Encode or decode text and files, including URL-safe Base64.', cat: 'encode', keywords: 'data uri binary atob btoa', C: C.Base64Tool },
  { id: 'url-encode', name: 'URL encode', desc: 'Percent-encode text for a URL, or decode it back.', cat: 'encode', keywords: 'percent escape uri component query', C: X.UrlEncode },
  { id: 'html-entities', name: 'HTML entities', desc: 'Escape < > & for HTML, or turn entities back into characters.', cat: 'encode', keywords: 'escape unescape amp lt gt xss', C: X.HtmlEntities },
  { id: 'jwt-decode', name: 'JWT decoder', desc: 'Read the header, claims and expiry of a JSON Web Token.', cat: 'encode', keywords: 'token bearer auth oauth claims', C: C.JwtDecode },

  { id: 'uuid', name: 'UUID generator', desc: 'Make random v4 or time-ordered v7 UUIDs, one or many.', cat: 'generate', keywords: 'guid id unique identifier', C: C.Uuid },
  { id: 'password', name: 'Password generator', desc: 'Strong random passwords with the character sets you choose.', cat: 'generate', keywords: 'secret random key entropy', C: C.Password },
  { id: 'hash', name: 'Hash & checksum', desc: 'SHA-256, SHA-1, SHA-384 and SHA-512 of text or a file.', cat: 'generate', keywords: 'sha digest checksum integrity verify', C: C.Hash },
  { id: 'lorem', name: 'Lorem ipsum', desc: 'Placeholder words, sentences or paragraphs.', cat: 'generate', keywords: 'placeholder dummy filler text', C: C.Lorem },

  { id: 'diff', name: 'Text diff', desc: 'Compare two versions line by line and see what changed.', cat: 'text', keywords: 'compare difference changes patch', C: C.Diff },
  { id: 'regex', name: 'Regex tester', desc: 'Try a regular expression against text with live matches and groups.', cat: 'text', keywords: 'regular expression regexp pattern match', C: C.Regex },
  { id: 'case-convert', name: 'Case converter', desc: 'camelCase, snake_case, kebab-case and seven more at once.', cat: 'text', keywords: 'camel snake kebab pascal constant slug rename', C: C.CaseConvert },
  { id: 'lines', name: 'Sort & dedupe lines', desc: 'Sort lines, drop duplicates and blanks, trim and reverse.', cat: 'text', keywords: 'unique sort list clean duplicates', C: X.Lines },
  { id: 'text-stats', name: 'Word & character count', desc: 'Characters, words, lines, bytes and reading time.', cat: 'text', keywords: 'length counter words bytes', C: C.TextStats },

  { id: 'timestamp', name: 'Unix timestamp', desc: 'Convert between Unix time and readable dates in UTC and your zone.', cat: 'time', keywords: 'epoch date time iso 8601 convert', C: C.Timestamp },
  { id: 'cron', name: 'Cron explainer', desc: 'Read a cron schedule in plain English and see its next runs.', cat: 'time', keywords: 'crontab schedule job', C: C.CronTool },
  { id: 'number-base', name: 'Number bases', desc: 'Convert whole numbers between decimal, hex, binary and octal.', cat: 'time', keywords: 'hexadecimal binary octal radix convert', C: C.NumberBase },
  { id: 'chmod', name: 'chmod calculator', desc: 'Work out Unix file permissions as 755 or rwxr-xr-x.', cat: 'time', keywords: 'permissions unix linux file mode', C: C.Chmod },

  { id: 'color', name: 'Colour converter', desc: 'HEX, RGB, HSL and OKLCH, with text contrast ratios.', cat: 'web', keywords: 'color hex rgb hsl oklch contrast wcag picker', C: C.Color },
  { id: 'url-parse', name: 'URL parser', desc: 'Split a URL into its parts and read the query string as JSON.', cat: 'web', keywords: 'query string params host path', C: C.UrlParse },
  { id: 'http-status', name: 'HTTP status codes', desc: 'What each status code means, searchable.', cat: 'web', keywords: '404 500 301 response error reference', C: C.HttpStatus },
]

export const byId = (id: string) => TOOLS.find((t) => t.id === id)

export function searchTools(query: string): Tool[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return TOOLS
  const score = (t: Tool) => {
    const name = t.name.toLowerCase()
    const hay = `${name} ${t.id} ${t.desc} ${t.keywords ?? ''}`.toLowerCase()
    if (!terms.every((q) => hay.includes(q))) return 0
    return name.startsWith(terms[0]) ? 3 : terms.every((q) => name.includes(q)) ? 2 : 1
  }
  return TOOLS.map((t) => [score(t), t] as const)
    .filter(([s]) => s > 0)
    .sort((a, b) => b[0] - a[0])
    .map(([, t]) => t)
}
