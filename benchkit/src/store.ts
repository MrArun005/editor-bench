// Favourites, recently used tools and theme, kept in this browser only.
import { useSyncExternalStore } from 'react'

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage blocked: state still works for this visit */
  }
}

const state = {
  favorites: read<string[]>('benchkit.favorites', []),
  recent: read<string[]>('benchkit.recent', []),
  theme: read<'light' | 'dark' | null>('benchkit.theme', null),
}
let snapshot = { ...state }
const listeners = new Set<() => void>()
const emit = () => {
  snapshot = { ...state }
  listeners.forEach((l) => l())
}

export function useStore() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => snapshot,
  )
}

export function toggleFavorite(id: string) {
  state.favorites = state.favorites.includes(id) ? state.favorites.filter((f) => f !== id) : [...state.favorites, id]
  write('benchkit.favorites', state.favorites)
  emit()
}

export function markUsed(id: string) {
  state.recent = [id, ...state.recent.filter((r) => r !== id)].slice(0, 6)
  write('benchkit.recent', state.recent)
  emit()
}

export function applyTheme() {
  if (state.theme) document.documentElement.dataset.theme = state.theme
}

export function toggleTheme() {
  const current = document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  state.theme = current === 'dark' ? 'light' : 'dark'
  write('benchkit.theme', state.theme)
  applyTheme()
  emit()
}
