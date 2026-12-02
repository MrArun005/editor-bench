// Pure data helpers: JSON, YAML, CSV, TypeScript inference, JWT.
import * as yaml from 'js-yaml'
import Papa from 'papaparse'
import { base64ToBytes } from './text'

export function parseJson(input: string): unknown {
  if (!input.trim()) throw new Error('Nothing to parse yet. Paste some JSON.')
  try {
    return JSON.parse(input)
  } catch (e) {
    const msg = (e as Error).message
    const pos = /position (\d+)/.exec(msg)
    if (pos) {
      const before = input.slice(0, Number(pos[1]))
      const line = before.split('\n').length
      const col = before.length - before.lastIndexOf('\n')
      throw new Error(`Invalid JSON at line ${line}, column ${col}: ${msg}`)
    }
    throw new Error(`Invalid JSON: ${msg}`)
  }
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]),
    )
  }
  return v
}

export function formatJson(input: string, indent: '2' | '4' | 'tab' | 'min', sort = false): string {
  let v = parseJson(input)
  if (sort) v = sortKeys(v)
  if (indent === 'min') return JSON.stringify(v)
  return JSON.stringify(v, null, indent === 'tab' ? '\t' : Number(indent))
}

export function jsonToYaml(input: string): string {
  return yaml.dump(parseJson(input), { lineWidth: 100, noRefs: true })
}

export function yamlToJson(input: string): string {
  if (!input.trim()) throw new Error('Nothing to parse yet. Paste some YAML.')
  try {
    return JSON.stringify(yaml.load(input), null, 2)
  } catch (e) {
    throw new Error(`Invalid YAML: ${(e as Error).message}`)
  }
}

export function jsonToCsv(input: string): string {
  const v = parseJson(input)
  const rows = Array.isArray(v) ? v : [v]
  if (!rows.length) return ''
  if (!rows.every((r) => r && typeof r === 'object' && !Array.isArray(r))) {
    throw new Error('CSV needs a JSON array of objects, like [{"id": 1}, {"id": 2}].')
  }
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r as object)))]
  const flat = rows.map((r) =>
    Object.fromEntries(
      keys.map((k) => {
        const val = (r as Record<string, unknown>)[k]
        return [k, val !== null && typeof val === 'object' ? JSON.stringify(val) : val]
      }),
    ),
  )
  return Papa.unparse(flat, { columns: keys })
}

export function csvToJson(input: string): string {
  if (!input.trim()) throw new Error('Nothing to parse yet. Paste some CSV with a header row.')
  const res = Papa.parse<Record<string, unknown>>(input.trim(), { header: true, dynamicTyping: true, skipEmptyLines: true })
  const fatal = res.errors.find((e) => e.type !== 'Delimiter')
  if (fatal) throw new Error(`CSV problem on row ${(fatal.row ?? 0) + 2}: ${fatal.message}`)
  return JSON.stringify(res.data, null, 2)
}

// ---- JSON → TypeScript ----

const pascal = (s: string) => {
  const p = s.replace(/[^A-Za-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : '')).replace(/^[a-z]/, (c) => c.toUpperCase())
  return /^[A-Za-z_]/.test(p) ? p : `T${p}`
}
const singular = (s: string) => (/ies$/i.test(s) ? s.slice(0, -3) + 'y' : /s$/i.test(s) && !/ss$/i.test(s) ? s.slice(0, -1) : s + 'Item')

export function jsonToTs(input: string, rootName = 'Root'): string {
  const decls: string[] = []
  const used = new Set<string>()

  const infer = (samples: unknown[], name: string): string => {
    const parts = new Set<string>()
    const objects: Record<string, unknown>[] = []
    const arrays: unknown[][] = []
    for (const s of samples) {
      if (s === null) parts.add('null')
      else if (Array.isArray(s)) arrays.push(s)
      else if (typeof s === 'object') objects.push(s as Record<string, unknown>)
      else parts.add(typeof s)
    }
    if (arrays.length) {
      const el = infer(arrays.flat(), singular(name))
      parts.add(/[| ]/.test(el) ? `(${el})[]` : `${el}[]`)
    }
    if (objects.length) {
      let iface = pascal(name)
      for (let n = 2; used.has(iface); n++) iface = pascal(name) + n
      used.add(iface)
      const keys = [...new Set(objects.flatMap((o) => Object.keys(o)))]
      const slot = decls.push('') - 1
      const fields = keys.map((k) => {
        const present = objects.filter((o) => k in o)
        const prop = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)
        return `  ${prop}${present.length < objects.length ? '?' : ''}: ${infer(present.map((o) => o[k]), k)}`
      })
      decls[slot] = `export interface ${iface} {\n${fields.join('\n')}\n}`
      parts.add(iface)
    }
    return parts.size ? [...parts].join(' | ') : 'unknown'
  }

  const root = infer([parseJson(input)], rootName)
  if (!decls.length || root !== pascal(rootName)) decls.unshift(`export type ${pascal(rootName)}${decls.length ? 'Value' : ''} = ${root}`)
  return decls.join('\n\n') + '\n'
}

// ---- JWT ----

export interface DecodedJwt {
  header: unknown
  payload: Record<string, unknown>
  signature: string
  times: { claim: string; label: string; date: Date }[]
  expired: boolean | null
}

export function decodeJwt(token: string, now = Date.now()): DecodedJwt {
  const parts = token.trim().replace(/^Bearer\s+/i, '').split('.')
  if (parts.length !== 3) throw new Error(`A JWT has 3 parts separated by dots. This has ${parts.length}.`)
  const part = (s: string, what: string) => {
    try {
      return JSON.parse(new TextDecoder().decode(base64ToBytes(s)))
    } catch {
      throw new Error(`The ${what} is not Base64URL-encoded JSON.`)
    }
  }
  const header = part(parts[0], 'header')
  const payload = part(parts[1], 'payload')
  const labels: Record<string, string> = { iat: 'Issued', nbf: 'Not valid before', exp: 'Expires' }
  const times = Object.keys(labels)
    .filter((c) => typeof payload?.[c] === 'number')
    .map((c) => ({ claim: c, label: labels[c], date: new Date(payload[c] * 1000) }))
  const expired = typeof payload?.exp === 'number' ? payload.exp * 1000 < now : null
  return { header, payload, signature: parts[2], times, expired }
}
