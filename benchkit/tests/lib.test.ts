import { describe, expect, it } from 'vitest'
import * as T from '../src/lib/text'
import * as D from '../src/lib/data'
import * as M from '../src/lib/misc'
import { detectText, detectFile } from '../src/detect'

describe('text', () => {
  it('base64 round-trips UTF-8 and rejects junk', () => {
    expect(T.base64Encode('héllo ✓')).toBe('aMOpbGxvIOKckw==')
    expect(T.base64Decode('aMOpbGxvIOKckw==')).toBe('héllo ✓')
    expect(T.base64Decode(T.base64Encode('a?b>c~', true))).toBe('a?b>c~')
    expect(T.base64Encode('??>>', true)).not.toMatch(/[+/=]/)
    expect(() => T.base64Decode('not base64!')).toThrow(/Base64/)
    expect(() => T.base64Decode('/9j/4AAQ')).toThrow(/not UTF-8/)
  })
  it('url and html', () => {
    expect(T.urlEncode('a b&c=d/é', false)).toBe('a%20b%26c%3Dd%2F%C3%A9')
    expect(T.urlEncode('https://x.dev/a b?q=é', true)).toBe('https://x.dev/a%20b?q=%C3%A9')
    expect(T.urlDecode('a+b%26c')).toBe('a b&c')
    expect(() => T.urlDecode('%zz')).toThrow()
    expect(T.htmlEncode(`<a href="x">Tom & 'Jerry'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;')
    expect(T.htmlDecode('&lt;p&gt;&copy; &#8364;&#x1F600; &bogus;')).toBe('<p>© €😀 &bogus;')
    expect(T.htmlEncode('é😀', true)).toBe('&#233;&#128512;')
  })
  it('cases', () => {
    expect(T.splitWords('parseHTTPResponse_code-v2')).toEqual(['parse', 'http', 'response', 'code', 'v2'])
    const c = Object.fromEntries(T.convertCases('user account ID').map((x) => [x.label, x.value]))
    expect(c.camelCase).toBe('userAccountId')
    expect(c['CONSTANT_CASE']).toBe('USER_ACCOUNT_ID')
    expect(c['kebab-case']).toBe('user-account-id')
  })
  it('lines and stats', () => {
    const o = { sort: 'natural', dedupe: true, trim: true, dropEmpty: true, reverse: false } as const
    expect(T.transformLines(' f10\nf2\n\nf2\nf1 ', o)).toBe('f1\nf2\nf10')
    const s = T.textStats('Hello world. Second one!\nThird?')
    expect(s.words).toBe(5)
    expect(s.lines).toBe(2)
    expect(s.sentences).toBe(3)
    expect(T.textStats('').lines).toBe(0)
    expect(T.textStats('é')['bytes (UTF-8)']).toBe(2)
    expect(T.lorem(5, 'words')).toBe('lorem ipsum dolor sit amet')
    expect(T.lorem(3, 'paragraphs').split('\n\n')).toHaveLength(3)
  })
})

describe('data', () => {
  it('json format, sort, errors', () => {
    expect(D.formatJson('{"b":1,"a":[1,2]}', 'min', true)).toBe('{"a":[1,2],"b":1}')
    expect(D.formatJson('{"a":1}', '2')).toBe('{\n  "a": 1\n}')
    expect(() => D.formatJson('{\n "a": 1,\n}', '2')).toThrow(/line 3/)
  })
  it('yaml and csv', () => {
    expect(D.jsonToYaml('{"a":{"b":[1,"x"]}}')).toBe('a:\n  b:\n    - 1\n    - x\n')
    expect(JSON.parse(D.yamlToJson('a:\n  b: [1, x]\nc: true'))).toEqual({ a: { b: [1, 'x'] }, c: true })
    expect(() => D.yamlToJson('a: [1')).toThrow(/Invalid YAML/)
    expect(D.jsonToCsv('[{"id":1,"n":"a,b"},{"id":2,"tags":["x"]}]')).toBe('id,n,tags\r\n1,"a,b",\r\n2,,"[""x""]"')
    expect(JSON.parse(D.csvToJson('id,name\n1,Ada\n2,"Lin, Wei"\n'))).toEqual([{ id: 1, name: 'Ada' }, { id: 2, name: 'Lin, Wei' }])
    expect(() => D.jsonToCsv('[1,2]')).toThrow(/array of objects/)
  })
  it('json to typescript', () => {
    const ts = D.jsonToTs('{"id":1,"tags":["a"],"owner":{"name":"x","email":null},"items":[{"sku":"a","qty":1},{"sku":"b"}]}')
    expect(ts).toContain('export interface Root {')
    expect(ts).toContain('  tags: string[]')
    expect(ts).toContain('  owner: Owner')
    expect(ts).toContain('  email: null')
    expect(ts).toContain('  items: Item[]')
    expect(ts).toContain('  qty?: number')
    expect(D.jsonToTs('[1,"a"]')).toBe('export type Root = (number | string)[]\n')
    expect(D.jsonToTs('[{"a":1}]')).toContain('export type RootValue = RootItem[]')
  })
  it('jwt', () => {
    const tok = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyLCJleHAiOjE1MTYyNDI2MjJ9.x'
    const j = D.decodeJwt('Bearer ' + tok, 1516240000000)
    expect(j.header).toEqual({ alg: 'HS256', typ: 'JWT' })
    expect(j.payload.name).toBe('John Doe')
    expect(j.expired).toBe(false)
    expect(D.decodeJwt(tok).expired).toBe(true)
    expect(j.times.map((t) => t.claim)).toEqual(['iat', 'exp'])
    expect(() => D.decodeJwt('a.b')).toThrow(/3 parts/)
  })
})

describe('misc', () => {
  it('timestamps', () => {
    expect(M.parseTime('1767225600').toISOString()).toBe('2026-01-01T00:00:00.000Z')
    expect(M.parseTime('1767225600000').toISOString()).toBe('2026-01-01T00:00:00.000Z')
    expect(M.parseTime('1767225600000000').toISOString()).toBe('2026-01-01T00:00:00.000Z')
    expect(M.parseTime('0').getTime()).toBe(0)
    expect(M.parseTime('2026-01-01T05:30:00+05:30').getTime()).toBe(1767225600000)
    expect(() => M.parseTime('next tuesday-ish')).toThrow()
    const now = new Date('2026-01-01T00:00:00Z')
    expect(M.relativeTime(new Date('2025-12-31T21:00:00Z'), now)).toBe('3 hours ago')
    expect(M.relativeTime(new Date('2026-01-03T00:00:00Z'), now)).toBe('in 2 days')
  })
  it('cron', () => {
    expect(M.describeCron(M.parseCron('*/15 * * * *'))).toBe('Every 15 minutes.')
    expect(M.describeCron(M.parseCron('30 9 * * 1-5'))).toBe('At 09:30, on Monday, Tuesday, Wednesday, Thursday and Friday.')
    expect(M.describeCron(M.parseCron('0 0 1 jan *'))).toBe('At 00:00, on day 1 of the month, in January.')
    expect(M.describeCron(M.parseCron('@hourly'))).toBe('Every hour, on the hour.')
    expect(M.parseCron('0 0 * * 7').sets[4]).toEqual([0])
    expect(M.parseCron('5/20 * * * *').sets[0]).toEqual([5, 25, 45])
    expect(() => M.parseCron('60 * * * *')).toThrow(/minute/)
    expect(() => M.parseCron('* * *')).toThrow(/5 fields/)
    const next = M.cronNext(M.parseCron('30 9 * * 1-5'), new Date(2026, 0, 2, 10, 0), 3) // Fri 2 Jan 2026, local time
    expect(next.map((d) => [d.getDate(), d.getHours(), d.getMinutes()])).toEqual([[5, 9, 30], [6, 9, 30], [7, 9, 30]])
    // both day fields restricted: either matches
    const either = M.cronNext(M.parseCron('0 0 13 * 5'), new Date(2026, 1, 1), 3)
    expect(either.map((d) => d.getDate())).toEqual([6, 13, 20])
    expect(M.cronNext(M.parseCron('0 0 29 2 *'), new Date(2026, 0, 1), 1)[0].getFullYear()).toBe(2028)
  })
  it('number bases and chmod', () => {
    expect(M.parseInteger('0xff', 'auto')).toBe(255n)
    expect(M.parseInteger('-0b1010', 'auto')).toBe(-10n)
    expect(M.parseInteger('1_000', 'auto')).toBe(1000n)
    expect(M.parseInteger('ff', 16)).toBe(255n)
    expect(M.parseInteger('ffffffffffffffffffff', 16).toString()).toBe('1208925819614629174706175')
    expect(() => M.parseInteger('12', 2)).toThrow(/base 2/)
    expect(M.octalToSymbolic('754')).toBe('rwxr-xr--')
    expect(M.symbolicToOctal('-rw-r--r--')).toBe('644')
    expect(() => M.octalToSymbolic('888')).toThrow()
  })
  it('colour', () => {
    const f = (s: string) => Object.fromEntries(M.colorFormats(M.parseColor(s)).map((x) => [x.label, x.value]))
    expect(f('#f00')).toEqual({ HEX: '#ff0000', RGB: 'rgb(255 0 0)', HSL: 'hsl(0 100% 50%)', OKLCH: 'oklch(62.8% 0.258 29.2)' })
    expect(f('hsl(120, 100%, 25%)').HEX).toBe('#008000')
    expect(f('rgba(0, 0, 255, 0.5)').HEX).toBe('#0000ff80')
    expect(f('#fff').OKLCH).toBe('oklch(100% 0 0)')
    expect(M.contrast(M.parseColor('#000'), M.parseColor('#fff'))).toBeCloseTo(21, 5)
    expect(() => M.parseColor('blurple')).toThrow()
  })
  it('generators', async () => {
    const u = M.uuidV7(1767225600000)
    expect(u).toMatch(/^019b7[0-9a-f]{3}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(parseInt(u.replace(/-/g, '').slice(0, 12), 16)).toBe(1767225600000)
    const p = M.password(40, ['lower', 'digits'], true)
    expect(p).toMatch(/^[a-z0-9]{40}$/)
    expect(p).not.toMatch(/[0ol1]/)
    expect(() => M.password(8, [])).toThrow()
    expect(M.passwordBits(20, ['lower', 'upper', 'digits'])).toBe(119)
    expect(await M.digestHex('SHA-256', new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('detect', () => {
  const first = (s: string) => detectText(s)[0]?.tool
  it('recognises common pastes', () => {
    expect(first('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc')).toBe('jwt-decode')
    expect(first('{"a": 1}')).toBe('json-format')
    expect(first('{"a": 1,}')).toBe('json-format')
    expect(first('1767225600')).toBe('timestamp')
    expect(first('2026-01-01T00:00:00Z')).toBe('timestamp')
    expect(first('019b7a3e-1c00-7abc-8def-0123456789ab')).toBe('uuid')
    expect(first('#2f5bea')).toBe('color')
    expect(first('https://example.com/a?b=1')).toBe('url-parse')
    expect(first('*/5 * * * *')).toBe('cron')
    expect(first('rwxr-xr-x')).toBe('chmod')
    expect(first('0xdeadbeef')).toBe('number-base')
    expect(first('aGVsbG8gd29ybGQgZm9vYmFy')).toBe('base64')
    expect(first('id,name\n1,Ada\n2,Lin')).toBe('json-csv')
    expect(first('name: x\nversion: 2')).toBe('json-yaml')
    expect(first('hello world')).toBe('text-stats')
    expect(detectText('')).toEqual([])
    expect(detectText('404').map((s) => s.tool)).toContain('http-status')
  })
  it('files', () => {
    expect(detectFile({ name: 'a.csv', type: 'text/csv', size: 10 }, 'a,b\n1,2')[0].tool).toBe('json-csv')
    expect(detectFile({ name: 'a.bin', type: '', size: 10 }).map((s) => s.tool)).toEqual(['hash', 'base64'])
  })
})
