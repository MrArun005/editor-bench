// Shared building blocks for tools.
import { useEffect, useRef, useState, type FC, type ReactNode } from 'react'

export interface Payload {
  text?: string
  file?: File
}
export interface ToolProps {
  initial?: Payload
}
export type CategoryId = 'format' | 'encode' | 'generate' | 'text' | 'time' | 'web'
export interface Tool {
  id: string
  name: string
  desc: string
  cat: CategoryId
  keywords?: string
  C: FC<ToolProps>
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setDone(true)
    setTimeout(() => setDone(false), 1200)
  }
  return (
    <button type="button" className="btn small" onClick={copy} disabled={!text}>
      {done ? 'Copied' : label}
    </button>
  )
}

/** Label/value rows, each with its own copy button. */
export function Rows({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <dl className="rows">
      {rows.map((r) => (
        <div className="row" key={r.label}>
          <dt>{r.label}</dt>
          <dd>{r.value || ' '}</dd>
          <CopyButton text={r.value} />
        </div>
      ))}
    </dl>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return children ? (
    <p className="error" role="alert">
      {children}
    </p>
  ) : null
}

export function Pane({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="pane">
      <header className="pane-head">
        <h2>{title}</h2>
        <div className="pane-actions">{actions}</div>
      </header>
      {children}
    </section>
  )
}

export function Segmented<T extends string>({ id, value, choices, onChange }: { id: string; value: T; choices: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" id={id}>
      {choices.map(([v, label]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function OpenFile({ onText }: { onText: (text: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className="btn small" onClick={() => ref.current?.click()}>
        Open file
      </button>
      <input
        ref={ref}
        type="file"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (f) onText(await f.text())
          e.target.value = ''
        }}
      />
    </>
  )
}

// ---- Text-in, text-out tools ----

export type Opts = Record<string, string | boolean>
export type Control =
  | { id: string; type: 'choice'; label: string; choices: [string, string][]; value: string }
  | { id: string; type: 'check'; label: string; value: boolean }

export interface TransformSpec {
  controls?: Control[]
  sample: string | ((o: Opts) => string)
  run: (input: string, o: Opts) => string | Promise<string>
  inputLabel?: string
  outputLabel?: string | ((o: Opts) => string)
  note?: string
  /** Options to apply when the tool is opened with pasted or dropped text. */
  onInitial?: (text: string) => Opts
}

export function makeTransform(spec: TransformSpec): FC<ToolProps> {
  return function Transform({ initial }) {
    const sampleFor = (o: Opts) => (typeof spec.sample === 'function' ? spec.sample(o) : spec.sample)
    const [opts, setOpts] = useState<Opts>(() => ({
      ...Object.fromEntries((spec.controls ?? []).map((c) => [c.id, c.value])),
      ...(initial?.text !== undefined ? spec.onInitial?.(initial.text) : {}),
    }))
    const [input, setInput] = useState(() => initial?.text ?? sampleFor(opts))
    const [touched, setTouched] = useState(initial?.text !== undefined)
    const [out, setOut] = useState({ text: '', error: '' })

    useEffect(() => {
      let live = true
      Promise.resolve()
        .then(() => spec.run(input, opts))
        .then(
          (text) => live && setOut({ text, error: '' }),
          (e: Error) => live && setOut({ text: '', error: e.message || String(e) }),
        )
      return () => {
        live = false
      }
    }, [input, opts])

    const setOpt = (id: string, v: string | boolean) => {
      const next = { ...opts, [id]: v }
      setOpts(next)
      if (!touched) setInput(sampleFor(next))
    }
    const edit = (text: string) => {
      setInput(text)
      setTouched(true)
    }
    const outLabel = typeof spec.outputLabel === 'function' ? spec.outputLabel(opts) : (spec.outputLabel ?? 'Output')

    return (
      <div className="tool-body">
        {spec.controls && (
          <div className="controls">
            {spec.controls.map((c) =>
              c.type === 'choice' ? (
                <label className="control" key={c.id}>
                  <span>{c.label}</span>
                  <Segmented id={`opt-${c.id}`} value={opts[c.id] as string} choices={c.choices} onChange={(v) => setOpt(c.id, v)} />
                </label>
              ) : (
                <label className="check" key={c.id}>
                  <input id={`opt-${c.id}`} type="checkbox" checked={opts[c.id] as boolean} onChange={(e) => setOpt(c.id, e.target.checked)} />
                  {c.label}
                </label>
              ),
            )}
          </div>
        )}
        <div className="split">
          <Pane
            title={spec.inputLabel ?? 'Input'}
            actions={
              <>
                {!touched && <span className="tag">Example</span>}
                <OpenFile onText={edit} />
                <button type="button" className="btn small" onClick={() => edit('')} disabled={!input}>
                  Clear
                </button>
              </>
            }
          >
            <textarea id="tool-input" className="code" value={input} onChange={(e) => edit(e.target.value)} spellCheck={false} placeholder="Paste or type here" />
          </Pane>
          <Pane title={outLabel} actions={<CopyButton text={out.text} />}>
            {out.error ? <ErrorNote>{out.error}</ErrorNote> : <textarea id="tool-output" className="code" value={out.text} readOnly spellCheck={false} />}
          </Pane>
        </div>
        {spec.note && <p className="note">{spec.note}</p>}
      </div>
    )
  }
}
