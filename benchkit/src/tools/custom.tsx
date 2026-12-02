// Tools with their own layout.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { diffLines } from 'diff'
import { CopyButton, ErrorNote, Pane, Rows, Segmented, type ToolProps } from '../ui'
import { decodeJwt } from '../lib/data'
import { bytesToBase64, convertCases, lorem, textStats } from '../lib/text'
import * as M from '../lib/misc'
import { Base64 } from './transforms'

function attempt<T>(fn: () => T): { value?: T; error?: string } {
  try {
    return { value: fn() }
  } catch (e) {
    return { error: (e as Error).message }
  }
}

function Field({ id, label, value, onChange, mono = true, example }: { id: string; label: string; value: string; onChange: (v: string) => void; mono?: boolean; example?: boolean }) {
  return (
    <label className="field" htmlFor={id}>
      <span>
        {label} {example && <span className="tag">Example</span>}
      </span>
      <input id={id} className={mono ? 'code' : ''} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoComplete="off" />
    </label>
  )
}

// ---- JWT ----

const SAMPLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzQ4MjEiLCJuYW1lIjoiQWRhIExvdmVsYWNlIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzY3MjI1NjAwLCJleHAiOjE3NjcyMjkyMDB9.c2lnbmF0dXJlLW5vdC12ZXJpZmllZA'

export function JwtDecode({ initial }: ToolProps) {
  const [token, setToken] = useState(initial?.text ?? SAMPLE_JWT)
  const r = attempt(() => decodeJwt(token))
  const j = r.value
  return (
    <div className="tool-body">
      <Pane title="Token" actions={token === SAMPLE_JWT ? <span className="tag">Example</span> : null}>
        <textarea id="jwt-input" className="code short" value={token} onChange={(e) => setToken(e.target.value)} spellCheck={false} />
      </Pane>
      <ErrorNote>{r.error}</ErrorNote>
      {j && (
        <>
          <div className="chips">
            {j.expired !== null && <span className={`chip ${j.expired ? 'bad' : 'good'}`}>{j.expired ? 'Expired' : 'Not expired'}</span>}
            {j.times.map((t) => (
              <span className="chip" key={t.claim}>
                {t.label}: {t.date.toLocaleString()} ({M.relativeTime(t.date)})
              </span>
            ))}
          </div>
          <div className="split">
            <Pane title="Header" actions={<CopyButton text={JSON.stringify(j.header, null, 2)} />}>
              <pre className="code out">{JSON.stringify(j.header, null, 2)}</pre>
            </Pane>
            <Pane title="Payload" actions={<CopyButton text={JSON.stringify(j.payload, null, 2)} />}>
              <pre className="code out">{JSON.stringify(j.payload, null, 2)}</pre>
            </Pane>
          </div>
        </>
      )}
      <p className="note">This reads the token. It does not check the signature, so it cannot tell you whether the token is genuine.</p>
    </div>
  )
}

// ---- Generators ----

export function Uuid({ initial }: ToolProps) {
  const [version, setVersion] = useState<'v4' | 'v7'>('v4')
  const [count, setCount] = useState(5)
  const [seed, setSeed] = useState(0)
  const ids = useMemo(() => Array.from({ length: count }, () => (version === 'v4' ? crypto.randomUUID() : M.uuidV7())), [version, count, seed])
  const pasted = initial?.text?.trim()
  const ver = pasted ? pasted[14] : ''
  const v7time = ver === '7' ? new Date(parseInt(pasted!.replace(/-/g, '').slice(0, 12), 16)) : null
  return (
    <div className="tool-body">
      {pasted && (
        <p className="note">
          <code>{pasted}</code> is a version {ver} UUID{v7time ? `, created ${v7time.toLocaleString()}` : ''}.
        </p>
      )}
      <div className="controls">
        <label className="control">
          <span>Version</span>
          <Segmented id="uuid-version" value={version} choices={[['v4', 'v4 (random)'], ['v7', 'v7 (time-ordered)']]} onChange={setVersion} />
        </label>
        <label className="control">
          <span>How many</span>
          <input id="uuid-count" type="number" min={1} max={200} value={count} onChange={(e) => setCount(Math.max(1, Math.min(200, +e.target.value || 1)))} />
        </label>
        <button type="button" className="btn primary" onClick={() => setSeed(seed + 1)}>
          Generate again
        </button>
      </div>
      <Pane title={`${count} UUID${count > 1 ? 's' : ''}`} actions={<CopyButton text={ids.join('\n')} label="Copy all" />}>
        <pre className="code out">{ids.join('\n')}</pre>
      </Pane>
      <p className="note">v7 IDs start with the current time, so they sort by creation order. That suits database primary keys.</p>
    </div>
  )
}

const SETS: [keyof typeof M.CHARSETS, string][] = [['lower', 'a-z'], ['upper', 'A-Z'], ['digits', '0-9'], ['symbols', '!@#$']]

export function Password() {
  const [length, setLength] = useState(24)
  const [sets, setSets] = useState<(keyof typeof M.CHARSETS)[]>(['lower', 'upper', 'digits', 'symbols'])
  const [plain, setPlain] = useState(false)
  const [seed, setSeed] = useState(0)
  const r = useMemo(() => attempt(() => M.password(length, sets, plain)), [length, sets, plain, seed])
  const bits = M.passwordBits(length, sets, plain)
  const strength = bits >= 100 ? ['good', 'Strong'] : bits >= 64 ? ['warn', 'Fair'] : ['bad', 'Weak']
  return (
    <div className="tool-body">
      <div className="controls">
        <label className="control">
          <span>Length: {length}</span>
          <input id="pw-length" type="range" min={6} max={64} value={length} onChange={(e) => setLength(+e.target.value)} />
        </label>
        {SETS.map(([id, label]) => (
          <label className="check" key={id}>
            <input id={`pw-${id}`} type="checkbox" checked={sets.includes(id)} onChange={(e) => setSets(e.target.checked ? [...sets, id] : sets.filter((s) => s !== id))} />
            <code>{label}</code>
          </label>
        ))}
        <label className="check">
          <input id="pw-plain" type="checkbox" checked={plain} onChange={(e) => setPlain(e.target.checked)} />
          Skip look-alikes (0 O l 1)
        </label>
      </div>
      <ErrorNote>{r.error}</ErrorNote>
      {r.value && (
        <div className="big-out">
          <code>{r.value}</code>
          <div className="pane-actions">
            <span className={`chip ${strength[0]}`}>
              {strength[1]}: {bits} bits
            </span>
            <button type="button" className="btn" onClick={() => setSeed(seed + 1)}>
              New password
            </button>
            <CopyButton text={r.value} />
          </div>
        </div>
      )}
      <p className="note">Made with your browser's cryptographic random generator. The password is never stored or sent anywhere.</p>
    </div>
  )
}

const ALGOS = ['SHA-256', 'SHA-1', 'SHA-384', 'SHA-512']

export function Hash({ initial }: ToolProps) {
  const [text, setText] = useState(initial?.file ? '' : (initial?.text ?? 'The quick brown fox jumps over the lazy dog'))
  const [file, setFile] = useState<File | undefined>(initial?.file)
  const [rows, setRows] = useState<{ label: string; value: string }[]>([])
  useEffect(() => {
    let live = true
    ;(async () => {
      const data = file ? new Uint8Array(await file.arrayBuffer()) : new TextEncoder().encode(text)
      const out = await Promise.all(ALGOS.map(async (a) => ({ label: a, value: await M.digestHex(a, data) })))
      if (live) setRows(out)
    })()
    return () => {
      live = false
    }
  }, [text, file])
  return (
    <div className="tool-body">
      <Pane
        title={file ? 'File' : 'Text'}
        actions={
          <label className="btn small">
            Choose file
            <input id="hash-file" type="file" hidden onChange={(e) => setFile(e.target.files?.[0])} />
          </label>
        }
      >
        {file ? (
          <p className="file-line">
            <code>{file.name}</code> ({file.size.toLocaleString()} bytes)
            <button type="button" className="btn small" onClick={() => setFile(undefined)}>
              Use text instead
            </button>
          </p>
        ) : (
          <textarea id="hash-input" className="code short" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        )}
      </Pane>
      <Rows rows={rows} />
      <p className="note">The file is read in this browser tab to compute the checksum. SHA-1 is listed for comparing against old checksums; do not use it for security.</p>
    </div>
  )
}

export function Lorem() {
  const [unit, setUnit] = useState<'paragraphs' | 'sentences' | 'words'>('paragraphs')
  const [count, setCount] = useState(3)
  const [seed, setSeed] = useState(0)
  const text = useMemo(() => lorem(count, unit), [count, unit, seed])
  return (
    <div className="tool-body">
      <div className="controls">
        <label className="control">
          <span>Amount</span>
          <input id="lorem-count" type="number" min={1} max={500} value={count} onChange={(e) => setCount(Math.max(1, Math.min(500, +e.target.value || 1)))} />
        </label>
        <Segmented id="lorem-unit" value={unit} choices={[['paragraphs', 'Paragraphs'], ['sentences', 'Sentences'], ['words', 'Words']]} onChange={setUnit} />
        <button type="button" className="btn" onClick={() => setSeed(seed + 1)}>
          Shuffle
        </button>
      </div>
      <Pane title="Placeholder text" actions={<CopyButton text={text} />}>
        <pre className="code out wrap">{text}</pre>
      </Pane>
    </div>
  )
}

// ---- Text ----

const DIFF_A = `server {
  listen 80;
  server_name example.com;
  root /var/www/html;
  gzip on;
}
`
const DIFF_B = `server {
  listen 443 ssl;
  server_name example.com www.example.com;
  root /var/www/html;
  gzip on;
  http2 on;
}
`

export function Diff({ initial }: ToolProps) {
  const [a, setA] = useState(initial?.text ?? DIFF_A)
  const [b, setB] = useState(initial?.text ? '' : DIFF_B)
  const parts = useMemo(() => diffLines(a, b), [a, b])
  const added = parts.filter((p) => p.added).reduce((n, p) => n + (p.count ?? 0), 0)
  const removed = parts.filter((p) => p.removed).reduce((n, p) => n + (p.count ?? 0), 0)
  return (
    <div className="tool-body">
      <div className="split">
        <Pane title="Before">
          <textarea id="diff-a" className="code" value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} />
        </Pane>
        <Pane title="After">
          <textarea id="diff-b" className="code" value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} placeholder="Paste the changed version here" />
        </Pane>
      </div>
      <Pane
        title="Changes"
        actions={
          added || removed ? (
            <>
              <span className="chip good">+{added} lines</span>
              <span className="chip bad">-{removed} lines</span>
            </>
          ) : (
            <span className="chip">Identical</span>
          )
        }
      >
        <pre className="code out diff">
          {parts.flatMap((p, i) =>
            p.value
              .replace(/\n$/, '')
              .split('\n')
              .map((line, j) => (
                <span key={`${i}-${j}`} className={p.added ? 'add' : p.removed ? 'del' : ''}>
                  {(p.added ? '+ ' : p.removed ? '- ' : '  ') + line + '\n'}
                </span>
              )),
          )}
        </pre>
      </Pane>
    </div>
  )
}

export function Regex({ initial }: ToolProps) {
  const [pattern, setPattern] = useState(String.raw`(\w+)@(\w+\.\w+)`)
  const [flags, setFlags] = useState('g')
  const [text, setText] = useState(initial?.text ?? 'Contact ada@example.com or lin@payments.dev.\nNot an address: sam@localhost')
  const r = attempt(() => {
    if (!pattern) return []
    const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g')
    const out: RegExpExecArray[] = []
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) && out.length < 1000) {
      out.push(m)
      if (m[0] === '') re.lastIndex++
      if (!flags.includes('g')) break
    }
    return out
  })
  const matches = r.value ?? []
  const marked: ReactNode[] = []
  let pos = 0
  matches.forEach((m, i) => {
    if (m[0] === '') return
    marked.push(text.slice(pos, m.index), <mark key={i}>{m[0]}</mark>)
    pos = m.index + m[0].length
  })
  marked.push(text.slice(pos))
  return (
    <div className="tool-body">
      <div className="controls grow">
        <Field id="re-pattern" label="Pattern" value={pattern} onChange={setPattern} />
        <label className="field narrow" htmlFor="re-flags">
          <span>Flags</span>
          <input id="re-flags" className="code" value={flags} onChange={(e) => setFlags(e.target.value.replace(/[^dgimsuvy]/g, ''))} spellCheck={false} />
        </label>
      </div>
      <ErrorNote>{r.error && `That pattern does not compile: ${r.error}`}</ErrorNote>
      <div className="split">
        <Pane title="Test text">
          <textarea id="re-text" className="code" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        </Pane>
        <Pane title="Matches" actions={<span className={`chip ${matches.length ? 'good' : ''}`}>{matches.length} match{matches.length === 1 ? '' : 'es'}</span>}>
          <pre className="code out wrap">{marked}</pre>
        </Pane>
      </div>
      {matches.some((m) => m.length > 1) && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Match</th>
                {matches[0].slice(1).map((_, i) => (
                  <th key={i}>Group {i + 1}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matches.slice(0, 50).map((m, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {[...m].map((g, k) => (
                    <td key={k}>
                      <code>{g ?? ''}</code>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">Uses JavaScript regular expressions. Other languages differ slightly, mainly in lookbehind and named groups.</p>
    </div>
  )
}

export function CaseConvert({ initial }: ToolProps) {
  const [text, setText] = useState(initial?.text ?? 'max retry attempts')
  return (
    <div className="tool-body">
      <Field id="case-input" label="Name or phrase" value={text} onChange={setText} example={text === 'max retry attempts'} />
      <Rows rows={convertCases(text)} />
    </div>
  )
}

export function TextStats({ initial }: ToolProps) {
  const [text, setText] = useState(initial?.text ?? 'Paste a commit message, a tweet or a whole document here. The counts update as you type.')
  const stats = textStats(text)
  return (
    <div className="tool-body">
      <div className="stats">
        {Object.entries(stats).map(([k, v]) => (
          <div key={k}>
            <strong>{typeof v === 'number' ? v.toLocaleString() : v}</strong>
            <span>{k}</span>
          </div>
        ))}
      </div>
      <Pane title="Text">
        <textarea id="stats-input" className="code tall" value={text} onChange={(e) => setText(e.target.value)} />
      </Pane>
    </div>
  )
}

// ---- Time & numbers ----

export function Timestamp({ initial }: ToolProps) {
  const [input, setInput] = useState(() => initial?.text?.trim() ?? String(Math.floor(Date.now() / 1000)))
  const r = attempt(() => M.parseTime(input))
  const d = r.value
  return (
    <div className="tool-body">
      <div className="controls grow">
        <Field id="ts-input" label="Unix timestamp or date" value={input} onChange={setInput} />
        <button type="button" className="btn" onClick={() => setInput(String(Math.floor(Date.now() / 1000)))}>
          Now
        </button>
      </div>
      <ErrorNote>{r.error}</ErrorNote>
      {d && (
        <Rows
          rows={[
            { label: 'Unix seconds', value: String(Math.floor(d.getTime() / 1000)) },
            { label: 'Unix milliseconds', value: String(d.getTime()) },
            { label: 'ISO 8601 (UTC)', value: d.toISOString() },
            { label: `Your time (${Intl.DateTimeFormat().resolvedOptions().timeZone})`, value: d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' }) },
            { label: 'UTC', value: d.toUTCString() },
            { label: 'Relative', value: M.relativeTime(d) },
          ]}
        />
      )}
      <p className="note">Numbers with 10 digits or fewer are read as seconds, 11 to 13 as milliseconds, and longer ones as micro- or nanoseconds.</p>
    </div>
  )
}

export function CronTool({ initial }: ToolProps) {
  const [expr, setExpr] = useState(initial?.text?.trim() ?? '30 9 * * 1-5')
  const r = attempt(() => {
    const c = M.parseCron(expr)
    return { text: M.describeCron(c), next: M.cronNext(c, new Date(), 5) }
  })
  return (
    <div className="tool-body">
      <Field id="cron-input" label="Cron expression (minute hour day-of-month month day-of-week)" value={expr} onChange={setExpr} example={expr === '30 9 * * 1-5'} />
      <ErrorNote>{r.error}</ErrorNote>
      {r.value && (
        <>
          <p className="big-text">{r.value.text}</p>
          <Pane title={`Next 5 runs (${Intl.DateTimeFormat().resolvedOptions().timeZone})`}>
            <ol className="runs">
              {r.value.next.map((d) => (
                <li key={d.getTime()}>
                  <code>{d.toLocaleString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</code>
                  <span>{M.relativeTime(d)}</span>
                </li>
              ))}
              {!r.value.next.length && <li>No run in the next 5 years.</li>}
            </ol>
          </Pane>
        </>
      )}
      <p className="note">Standard 5-field cron, plus shortcuts like @daily. Run times assume the server uses your time zone; many servers run cron in UTC.</p>
    </div>
  )
}

export function NumberBase({ initial }: ToolProps) {
  const [input, setInput] = useState(initial?.text?.trim() ?? '0xff')
  const [base, setBase] = useState<'auto' | '2' | '8' | '10' | '16'>('auto')
  const r = attempt(() => M.parseInteger(input, base === 'auto' ? 'auto' : Number(base)))
  const n = r.value
  return (
    <div className="tool-body">
      <div className="controls grow">
        <Field id="base-input" label="Number" value={input} onChange={setInput} />
        <label className="control">
          <span>Read as</span>
          <Segmented id="base-from" value={base} choices={[['auto', 'Auto'], ['2', 'Binary'], ['8', 'Octal'], ['10', 'Decimal'], ['16', 'Hex']]} onChange={setBase} />
        </label>
      </div>
      <ErrorNote>{r.error}</ErrorNote>
      {n !== undefined && (
        <Rows
          rows={[
            { label: 'Decimal', value: n.toString(10) },
            { label: 'Hex', value: n.toString(16) },
            { label: 'Binary', value: n.toString(2) },
            { label: 'Octal', value: n.toString(8) },
          ]}
        />
      )}
      <p className="note">Auto reads 0x as hex, 0b as binary and 0o as octal; anything else is decimal. Works for numbers of any size.</p>
    </div>
  )
}

const WHO = ['Owner', 'Group', 'Others']
const PERMS: [number, string][] = [[4, 'Read'], [2, 'Write'], [1, 'Execute']]

export function Chmod({ initial }: ToolProps) {
  const [octal, setOctal] = useState(() => {
    const t = initial?.text?.trim() ?? ''
    return /^[0-7]{3}$/.test(t) ? t : (attempt(() => M.symbolicToOctal(t)).value ?? '755')
  })
  const digits = /^[0-7]{3}$/.test(octal) ? [...octal].map(Number) : null
  const sym = digits ? M.octalToSymbolic(octal) : ''
  return (
    <div className="tool-body">
      <div className="controls">
        <label className="field narrow" htmlFor="chmod-octal">
          <span>Octal</span>
          <input id="chmod-octal" className="code" value={octal} maxLength={3} onChange={(e) => setOctal(e.target.value.replace(/[^0-7]/g, ''))} />
        </label>
      </div>
      <ErrorNote>{!digits && 'Enter three digits from 0 to 7, like 644.'}</ErrorNote>
      {digits && (
        <>
          <div className="table-wrap">
            <table className="perm">
              <thead>
                <tr>
                  <th></th>
                  {PERMS.map(([, p]) => (
                    <th key={p}>{p}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {WHO.map((who, i) => (
                  <tr key={who}>
                    <th>{who}</th>
                    {PERMS.map(([bit, p]) => (
                      <td key={p}>
                        <input
                          id={`chmod-${i}-${bit}`}
                          type="checkbox"
                          aria-label={`${who} can ${p.toLowerCase()}`}
                          checked={(digits[i] & bit) !== 0}
                          onChange={() => setOctal(digits.map((d, k) => (k === i ? d ^ bit : d)).join(''))}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Rows
            rows={[
              { label: 'Symbolic', value: sym },
              { label: 'Command', value: `chmod ${octal} file` },
            ]}
          />
        </>
      )}
    </div>
  )
}

// ---- Web ----

export function Color({ initial }: ToolProps) {
  const [input, setInput] = useState(initial?.text?.trim() ?? '#2f5bea')
  const r = attempt(() => M.parseColor(input))
  const c = r.value
  const white = { r: 255, g: 255, b: 255, a: 1 }
  const black = { r: 0, g: 0, b: 0, a: 1 }
  const formats = c ? M.colorFormats(c) : []
  const grade = (x: number) => (x >= 7 ? 'AAA' : x >= 4.5 ? 'AA' : x >= 3 ? 'AA large text only' : 'Fails')
  return (
    <div className="tool-body">
      <div className="controls grow">
        <Field id="color-input" label="Colour (hex, rgb or hsl)" value={input} onChange={setInput} />
        <label className="control">
          <span>Pick</span>
          <input id="color-pick" type="color" value={formats[0]?.value.slice(0, 7) ?? '#000000'} onChange={(e) => setInput(e.target.value)} />
        </label>
      </div>
      <ErrorNote>{r.error}</ErrorNote>
      {c && (
        <>
          <div className="swatches">
            {([['White text', white, '#fff'], ['Black text', black, '#000']] as const).map(([label, fg, css]) => (
              <div key={label} className="swatch" style={{ background: formats[1].value, color: css }}>
                <strong>{label}</strong>
                <span>
                  {M.contrast(c, fg).toFixed(2)}:1 · {grade(M.contrast(c, fg))}
                </span>
              </div>
            ))}
          </div>
          <Rows rows={formats} />
        </>
      )}
      <p className="note">Contrast grades follow WCAG 2: 4.5:1 for normal text (AA), 7:1 for AAA.</p>
    </div>
  )
}

export function UrlParse({ initial }: ToolProps) {
  const sample = 'https://api.example.com:8443/v1/orders/42?status=open&tag=a&tag=b&q=caf%C3%A9#items'
  const [input, setInput] = useState(initial?.text?.trim() ?? sample)
  const r = attempt(() => {
    try {
      return new URL(input.trim())
    } catch {
      throw new Error('Not a full URL. It needs a scheme, like https://example.com/path.')
    }
  })
  const u = r.value
  const params: Record<string, string | string[]> = {}
  u?.searchParams.forEach((v, k) => {
    params[k] = k in params ? [...[params[k]].flat(), v] : v
  })
  const json = JSON.stringify(params, null, 2)
  return (
    <div className="tool-body">
      <Field id="url-input" label="URL" value={input} onChange={setInput} example={input === sample} />
      <ErrorNote>{r.error}</ErrorNote>
      {u && (
        <>
          <Rows
            rows={[
              { label: 'Scheme', value: u.protocol.replace(':', '') },
              { label: 'Host', value: u.hostname },
              { label: 'Port', value: u.port || '(default)' },
              { label: 'Path', value: decodeURIComponentSafe(u.pathname) },
              { label: 'Query', value: u.search },
              { label: 'Fragment', value: u.hash },
              { label: 'Origin', value: u.origin },
            ].filter((x) => x.value)}
          />
          {u.search && (
            <Pane title="Query parameters as JSON" actions={<CopyButton text={json} />}>
              <pre className="code out">{json}</pre>
            </Pane>
          )}
        </>
      )}
    </div>
  )
}

function decodeURIComponentSafe(s: string) {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

const STATUS: [number, string, string][] = [
  [100, 'Continue', 'The server got the request headers; the client should send the body.'],
  [101, 'Switching Protocols', 'The server is switching protocol, for example to WebSocket.'],
  [200, 'OK', 'The request worked.'],
  [201, 'Created', 'The request worked and a new resource was made.'],
  [202, 'Accepted', 'The request was accepted but the work is not finished yet.'],
  [204, 'No Content', 'The request worked and there is nothing to send back.'],
  [206, 'Partial Content', 'The server is sending part of the resource, as asked by a Range header.'],
  [301, 'Moved Permanently', 'The resource has a new URL for good. Clients should update their links.'],
  [302, 'Found', 'The resource is temporarily at another URL.'],
  [303, 'See Other', 'Fetch the result from another URL with GET, usually after a POST.'],
  [304, 'Not Modified', 'The cached copy is still good; no body is sent.'],
  [307, 'Temporary Redirect', 'Temporarily at another URL; repeat the request with the same method.'],
  [308, 'Permanent Redirect', 'Moved for good; repeat the request with the same method.'],
  [400, 'Bad Request', 'The server could not understand the request, often malformed JSON or parameters.'],
  [401, 'Unauthorized', 'Not signed in: credentials are missing or wrong.'],
  [403, 'Forbidden', 'Signed in, but not allowed to do this.'],
  [404, 'Not Found', 'Nothing exists at this URL.'],
  [405, 'Method Not Allowed', 'The URL exists but does not accept this method (for example POST).'],
  [406, 'Not Acceptable', 'The server cannot produce a format listed in the Accept header.'],
  [408, 'Request Timeout', 'The client took too long to send the request.'],
  [409, 'Conflict', 'The request clashes with the current state, such as a duplicate or an edit conflict.'],
  [410, 'Gone', 'The resource was removed on purpose and will not come back.'],
  [411, 'Length Required', 'The server needs a Content-Length header.'],
  [412, 'Precondition Failed', 'An If-Match or similar condition was not met.'],
  [413, 'Content Too Large', 'The request body is bigger than the server allows.'],
  [415, 'Unsupported Media Type', 'The server does not accept this Content-Type.'],
  [418, "I'm a teapot", 'An April Fools joke from 1998 that stuck. Not used by real services.'],
  [422, 'Unprocessable Content', 'The request was well-formed but failed validation.'],
  [425, 'Too Early', 'The server will not risk processing a request that might be replayed.'],
  [428, 'Precondition Required', 'The server requires a conditional request, such as If-Match.'],
  [429, 'Too Many Requests', 'Rate limited. Check the Retry-After header.'],
  [431, 'Request Header Fields Too Large', 'Headers are too big, often because of oversized cookies.'],
  [451, 'Unavailable For Legal Reasons', 'Blocked for a legal reason.'],
  [500, 'Internal Server Error', 'The server hit an unexpected error. The fault is on the server side.'],
  [501, 'Not Implemented', 'The server does not support this method or feature.'],
  [502, 'Bad Gateway', 'A proxy got an invalid response from the server behind it.'],
  [503, 'Service Unavailable', 'The server is overloaded or down for maintenance.'],
  [504, 'Gateway Timeout', 'A proxy gave up waiting for the server behind it.'],
  [507, 'Insufficient Storage', 'The server has run out of space to finish the request.'],
  [511, 'Network Authentication Required', 'Sign in to the network first, as with a hotel Wi-Fi portal.'],
]
const CLASS = ['', 'Informational', 'Success', 'Redirect', 'Client error', 'Server error']

export function HttpStatus({ initial }: ToolProps) {
  const [q, setQ] = useState(initial?.text?.trim() ?? '')
  const needle = q.toLowerCase()
  const rows = STATUS.filter(([code, name, text]) => !needle || String(code).startsWith(needle) || `${name} ${text}`.toLowerCase().includes(needle))
  return (
    <div className="tool-body">
      <Field id="status-q" label="Search by code or word" value={q} onChange={setQ} mono={false} />
      <div className="table-wrap">
        <table className="status">
          <tbody>
            {rows.map(([code, name, text]) => (
              <tr key={code}>
                <td>
                  <span className={`chip c${Math.floor(code / 100)}`} title={CLASS[Math.floor(code / 100)]}>
                    {code}
                  </span>
                </td>
                <th>{name}</th>
                <td>{text}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td>No common status code matches "{q}".</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---- Base64 with file support ----

export function Base64Tool({ initial }: ToolProps) {
  const [file, setFile] = useState(initial?.file)
  const [out, setOut] = useState('')
  const [asUri, setAsUri] = useState(false)
  useEffect(() => {
    let live = true
    file?.arrayBuffer().then((buf) => live && setOut(bytesToBase64(new Uint8Array(buf))))
    return () => {
      live = false
    }
  }, [file])
  if (!file) return <Base64 initial={initial} />
  const big = file.size > 2_000_000
  const text = asUri ? `data:${file.type || 'application/octet-stream'};base64,${out}` : out
  return (
    <div className="tool-body">
      <p className="file-line">
        <code>{file.name}</code> ({file.size.toLocaleString()} bytes)
        <button type="button" className="btn small" onClick={() => setFile(undefined)}>
          Use text instead
        </button>
      </p>
      <div className="controls">
        <label className="check">
          <input id="b64-uri" type="checkbox" checked={asUri} onChange={(e) => setAsUri(e.target.checked)} />
          As a data: URI (for CSS or an img tag)
        </label>
      </div>
      <Pane title={`Base64 (${text.length.toLocaleString()} characters)`} actions={<CopyButton text={text} />}>
        <textarea id="b64-file-out" className="code" readOnly value={big ? text.slice(0, 20000) + '\n… (preview cut short; Copy gives all of it)' : text} />
      </Pane>
    </div>
  )
}
