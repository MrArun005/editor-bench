// Tools that turn one block of text into another.
import { makeTransform, type Control, type Opts } from '../ui'
import * as D from '../lib/data'
import * as T from '../lib/text'

const SAMPLE_JSON = `{"service":"checkout-api","version":"2.14.0","replicas":3,"healthy":true,"owner":{"team":"payments","oncall":"lin@example.com"},"endpoints":[{"path":"/v1/orders","method":"POST","timeoutMs":800},{"path":"/v1/orders/:id","method":"GET","timeoutMs":250,"cached":true}]}`
const SAMPLE_ROWS = `[{"id":1,"name":"Ada Lovelace","role":"admin","active":true},{"id":2,"name":"Lin, Wei","role":"editor","active":false},{"id":3,"name":"Sam Okafor","role":"viewer","active":true}]`
const SAMPLE_YAML = `service: checkout-api
version: 2.14.0
replicas: 3
owner:
  team: payments
endpoints:
  - path: /v1/orders
    method: POST
`
const SAMPLE_CSV = `id,name,role,active
1,Ada Lovelace,admin,true
2,"Lin, Wei",editor,false
3,Sam Okafor,viewer,true
`

const direction = (a: string, b: string, value = 'a'): Control => ({ id: 'dir', type: 'choice', label: 'Direction', choices: [['a', a], ['b', b]], value })
const looksJson = (t: string) => /^\s*[[{]/.test(t)

export const JsonFormat = makeTransform({
  controls: [
    { id: 'indent', type: 'choice', label: 'Indent', choices: [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs'], ['min', 'Minify']], value: '2' },
    { id: 'sort', type: 'check', label: 'Sort keys A-Z', value: false },
  ],
  sample: SAMPLE_JSON,
  inputLabel: 'JSON',
  outputLabel: (o) => (o.indent === 'min' ? 'Minified' : 'Formatted'),
  run: (input, o) => D.formatJson(input, o.indent as '2', o.sort as boolean),
})

export const JsonYaml = makeTransform({
  controls: [direction('JSON to YAML', 'YAML to JSON')],
  sample: (o) => (o.dir === 'a' ? SAMPLE_JSON : SAMPLE_YAML),
  inputLabel: 'Input',
  outputLabel: (o) => (o.dir === 'a' ? 'YAML' : 'JSON'),
  onInitial: (t): Opts => ({ dir: looksJson(t) ? 'a' : 'b' }),
  run: (input, o) => (o.dir === 'a' ? D.jsonToYaml(input) : D.yamlToJson(input)),
})

export const JsonCsv = makeTransform({
  controls: [direction('JSON to CSV', 'CSV to JSON')],
  sample: (o) => (o.dir === 'a' ? SAMPLE_ROWS : SAMPLE_CSV),
  outputLabel: (o) => (o.dir === 'a' ? 'CSV' : 'JSON'),
  onInitial: (t): Opts => ({ dir: looksJson(t) ? 'a' : 'b' }),
  run: (input, o) => (o.dir === 'a' ? D.jsonToCsv(input) : D.csvToJson(input)),
  note: 'JSON to CSV needs an array of objects. Nested values are written as JSON text in one cell. CSV to JSON reads the first row as column names.',
})

export const JsonTs = makeTransform({
  sample: SAMPLE_JSON,
  inputLabel: 'JSON',
  outputLabel: 'TypeScript',
  run: (input) => D.jsonToTs(input),
  note: 'Types are inferred from this one sample. A field is marked optional when some objects in an array leave it out.',
})

export const Base64 = makeTransform({
  controls: [direction('Encode', 'Decode'), { id: 'url', type: 'check', label: 'URL-safe (- and _, no padding)', value: false }],
  sample: (o) => (o.dir === 'a' ? 'user:correct horse battery staple' : 'dXNlcjpjb3JyZWN0IGhvcnNlIGJhdHRlcnkgc3RhcGxl'),
  outputLabel: (o) => (o.dir === 'a' ? 'Base64' : 'Text'),
  onInitial: (t): Opts => {
    try {
      T.base64Decode(t)
      return { dir: /^[A-Za-z0-9+/_=-]{8,}$/.test(t.trim()) ? 'b' : 'a' }
    } catch {
      return { dir: 'a' }
    }
  },
  run: (input, o) => (o.dir === 'a' ? T.base64Encode(input, o.url as boolean) : T.base64Decode(input)),
})

export const UrlEncode = makeTransform({
  controls: [direction('Encode', 'Decode'), { id: 'whole', type: 'check', label: 'Encoding a whole URL (keep : / ? & =)', value: false }],
  sample: (o) => (o.dir === 'a' ? 'name=Zoë Müller&redirect=/orders?id=42' : 'name%3DZo%C3%AB%20M%C3%BCller%26redirect%3D%2Forders%3Fid%3D42'),
  onInitial: (t): Opts => ({ dir: /%[0-9a-f]{2}/i.test(t) ? 'b' : 'a' }),
  run: (input, o) => (o.dir === 'a' ? T.urlEncode(input, o.whole as boolean) : T.urlDecode(input)),
})

export const HtmlEntities = makeTransform({
  controls: [direction('Escape', 'Unescape'), { id: 'all', type: 'check', label: 'Also escape non-ASCII characters', value: false }],
  sample: (o) => (o.dir === 'a' ? '<a href="/pricing?plan=pro&trial=1">Start "Pro" trial</a>' : '&lt;p&gt;Fish &amp; chips &mdash; &pound;9 &copy; 2026&lt;/p&gt;'),
  onInitial: (t): Opts => ({ dir: /&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(t) ? 'b' : 'a' }),
  run: (input, o) => (o.dir === 'a' ? T.htmlEncode(input, o.all as boolean) : T.htmlDecode(input)),
})

export const Lines = makeTransform({
  controls: [
    { id: 'sort', type: 'choice', label: 'Sort', choices: [['none', 'Keep order'], ['asc', 'A-Z'], ['desc', 'Z-A'], ['natural', 'Natural'], ['length', 'By length']], value: 'natural' },
    { id: 'dedupe', type: 'check', label: 'Remove duplicates', value: true },
    { id: 'trim', type: 'check', label: 'Trim spaces', value: true },
    { id: 'dropEmpty', type: 'check', label: 'Remove empty lines', value: true },
    { id: 'reverse', type: 'check', label: 'Reverse', value: false },
  ],
  sample: 'server-10.internal\nserver-2.internal\n  server-1.internal\n\nserver-2.internal\nserver-21.internal\n',
  inputLabel: 'Lines',
  run: (input, o) => T.transformLines(input, o as unknown as T.LineOpts),
  note: 'Natural sort puts server-2 before server-10.',
})
