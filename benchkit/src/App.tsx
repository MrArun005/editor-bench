import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { byId, CATEGORIES, searchTools, TOOLS } from './registry'
import { detectFile, detectText, isTextFile, type Suggestion } from './detect'
import { markUsed, toggleFavorite, toggleTheme, useStore } from './store'
import type { Payload, Tool } from './ui'

const route = () => decodeURIComponent(location.hash.slice(1))
const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

export function App() {
  const [id, setId] = useState(route)
  const [palette, setPalette] = useState(false)
  const handoff = useRef<{ id: string; payload: Payload } | null>(null)
  const tool = byId(id)

  useEffect(() => {
    const onHash = () => setId(route())
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      }
    }
    addEventListener('hashchange', onHash)
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('hashchange', onHash)
      removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    if (tool) markUsed(tool.id)
    document.title = tool ? `${tool.name} · Benchkit` : 'Benchkit'
    scrollTo(0, 0)
  }, [tool])

  const open = (toolId: string, payload?: Payload) => {
    handoff.current = payload ? { id: toolId, payload } : null
    setPalette(false)
    location.hash = toolId
  }
  const initial = tool && handoff.current?.id === tool.id ? handoff.current.payload : undefined

  return (
    <div className="page">
      <header className="top">
        <a className="brand" href="#" aria-label="Benchkit home">
          <span className="logo" aria-hidden="true">
            &lt;/&gt;
          </span>
          Benchkit
        </a>
        <button type="button" className="search-btn" onClick={() => setPalette(true)}>
          <span>Search {TOOLS.length} tools</span>
          <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        <button type="button" className="btn small" onClick={toggleTheme} aria-label="Switch between light and dark">
          Theme
        </button>
      </header>

      {tool ? <ToolPage key={tool.id} tool={tool} initial={initial} /> : <Home open={open} missing={id && !tool ? id : ''} />}

      <footer className="foot">
        <p>
          <strong>Nothing you paste or drop leaves this browser.</strong> Every tool runs on your device. No account, no tracking, and it keeps working offline once loaded.
        </p>
      </footer>

      {palette && <Palette open={open} close={() => setPalette(false)} />}
    </div>
  )
}

function Star({ id }: { id: string }) {
  const on = useStore().favorites.includes(id)
  return (
    <button
      type="button"
      className={`star ${on ? 'on' : ''}`}
      aria-pressed={on}
      aria-label={on ? 'Remove from favourites' : 'Add to favourites'}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        toggleFavorite(id)
      }}
    >
      {on ? '★' : '☆'}
    </button>
  )
}

function Card({ tool }: { tool: Tool }) {
  return (
    <a className="card" href={`#${tool.id}`}>
      <span className="card-name">{tool.name}</span>
      <span className="card-desc">{tool.desc}</span>
      <Star id={tool.id} />
    </a>
  )
}

const TRY: [string, string][] = [
  ['a JWT', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzQ4MjEiLCJuYW1lIjoiQWRhIExvdmVsYWNlIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzY3MjI1NjAwLCJleHAiOjE3NjcyMjkyMDB9.c2lnbmF0dXJlLW5vdC12ZXJpZmllZA'],
  ['a timestamp', '1767225600'],
  ['a cron line', '30 9 * * 1-5'],
  ['some JSON', '[{"id":1,"name":"Ada","role":"admin"},{"id":2,"name":"Lin","role":"editor"}]'],
  ['a colour', '#2f5bea'],
]

function Home({ open, missing }: { open: (id: string, p?: Payload) => void; missing: string }) {
  const { favorites, recent } = useStore()
  const [text, setText] = useState('')
  const [file, setFile] = useState<{ file: File; text?: string } | null>(null)
  const [over, setOver] = useState(false)
  const picker = useRef<HTMLInputElement>(null)

  const suggestions: Suggestion[] = useMemo(() => (file ? detectFile(file.file, file.text) : detectText(text)), [text, file])
  const payload: Payload = file ? { file: file.file, text: file.text } : { text }

  const take = async (f: File | undefined) => {
    if (!f) return
    setText('')
    setFile({ file: f, text: isTextFile(f) ? await f.text() : undefined })
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void take(e.dataTransfer.files[0])
  }
  const pick = (ids: string[]) => ids.map(byId).filter((t): t is Tool => !!t)

  return (
    <main>
      <section className="hero">
        <h1>Paste anything. Get the right tool.</h1>
        <p className="lede">
          {TOOLS.length} developer tools that run entirely in your browser. Paste a token, a timestamp or a blob of JSON and Benchkit works out what it is.
        </p>
        <div className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={onDrop}>
          {file ? (
            <p className="file-line">
              <code>{file.file.name}</code> ({file.file.size.toLocaleString()} bytes)
              <button type="button" className="btn small" onClick={() => setFile(null)}>
                Remove
              </button>
            </p>
          ) : (
            <textarea id="home-paste" className="code" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste text here, or drop a file" spellCheck={false} aria-label="Paste text here, or drop a file" />
          )}
          <div className="drop-bar">
            {suggestions.length ? (
              <div className="suggest" aria-live="polite">
                <span className="why">{suggestions[0].why}. Open in:</span>
                {suggestions.map((s, i) => (
                  <button type="button" key={s.tool} className={`btn ${i === 0 ? 'primary' : ''}`} title={s.why} onClick={() => open(s.tool, payload)}>
                    {byId(s.tool)?.name}
                  </button>
                ))}
              </div>
            ) : (
              <div className="suggest">
                <span className="why">Try</span>
                {TRY.map(([label, value]) => (
                  <button type="button" key={label} className="btn small" onClick={() => setText(value)}>
                    {label}
                  </button>
                ))}
                <button type="button" className="btn small" onClick={() => picker.current?.click()}>
                  Choose a file
                </button>
                <input ref={picker} id="home-file" type="file" hidden onChange={(e) => void take(e.target.files?.[0])} />
              </div>
            )}
          </div>
        </div>
        {missing && (
          <p className="error" role="alert">
            There is no tool called "{missing}". Pick one below.
          </p>
        )}
      </section>

      {favorites.length > 0 && (
        <section className="group">
          <h2>Favourites</h2>
          <div className="grid">
            {pick(favorites).map((t) => (
              <Card key={t.id} tool={t} />
            ))}
          </div>
        </section>
      )}
      {recent.length > 0 && (
        <section className="group">
          <h2>Recently used</h2>
          <div className="chips">
            {pick(recent).map((t) => (
              <a key={t.id} className="chip link" href={`#${t.id}`}>
                {t.name}
              </a>
            ))}
          </div>
        </section>
      )}
      {CATEGORIES.map((c) => (
        <section className="group" key={c.id}>
          <div className="group-head">
            <h2>{c.name}</h2>
            <p>{c.blurb}</p>
          </div>
          <div className="grid">
            {TOOLS.filter((t) => t.cat === c.id).map((t) => (
              <Card key={t.id} tool={t} />
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}

function ToolPage({ tool, initial }: { tool: Tool; initial?: Payload }) {
  const cat = CATEGORIES.find((c) => c.id === tool.cat)!
  const related = TOOLS.filter((t) => t.cat === tool.cat && t.id !== tool.id)
  return (
    <main>
      <nav className="crumbs">
        <a href="#">All tools</a> <span aria-hidden="true">/</span> {cat.name}
      </nav>
      <div className="tool-head">
        <div>
          <h1>{tool.name}</h1>
          <p className="lede">{tool.desc}</p>
        </div>
        <Star id={tool.id} />
      </div>
      <tool.C initial={initial} />
      <section className="group">
        <h2>More in {cat.name}</h2>
        <div className="chips">
          {related.map((t) => (
            <a key={t.id} className="chip link" href={`#${t.id}`}>
              {t.name}
            </a>
          ))}
        </div>
      </section>
    </main>
  )
}

function Palette({ open, close }: { open: (id: string) => void; close: () => void }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const results = useMemo(() => searchTools(q), [q])
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => setSel(0), [q])
  useEffect(() => {
    // Braces matter: newer browsers return a Promise from scrollIntoView, which React would treat as a cleanup.
    list.current?.children[sel]?.scrollIntoView({ block: 'nearest' })
  }, [sel])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Search tools">
        <input
          id="palette-q"
          autoFocus
          value={q}
          placeholder="Search tools, e.g. base64, cron, diff"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close()
            if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(s + 1, results.length - 1)))
            if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)))
            if (e.key === 'Enter' && results[sel]) open(results[sel].id)
          }}
        />
        <ul ref={list}>
          {results.map((t, i) => (
            <li key={t.id}>
              <button type="button" className={i === sel ? 'sel' : ''} onMouseEnter={() => setSel(i)} onClick={() => open(t.id)}>
                <span className="card-name">{t.name}</span>
                <span className="card-desc">{t.desc}</span>
              </button>
            </li>
          ))}
          {!results.length && <li className="empty">No tool matches "{q}". Try a shorter word.</li>}
        </ul>
      </div>
    </div>
  )
}
