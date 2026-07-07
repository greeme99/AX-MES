'use client'

import { create } from 'zustand'
import type { UserFavorite } from '@/types/mes'

const STORAGE_KEY = 'mes-portal-favorites'

function loadFromStorage(): UserFavorite[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveToStorage(favs: UserFavorite[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(favs))
}

interface FavoriteStore {
  favorites: UserFavorite[]
  hydrated: boolean
  hydrate: () => void
  toggle: (item: Omit<UserFavorite, 'addedAt' | 'sortOrder'>) => void
  remove: (menuId: string) => void
  isFavorite: (menuId: string) => boolean
}

export const useFavoriteStore = create<FavoriteStore>((set, get) => ({
  favorites: [],
  hydrated: false,

  hydrate: () => {
    if (get().hydrated) return
    const stored = loadFromStorage()
    set({ favorites: stored, hydrated: true })
  },

  toggle: (item) => {
    const favs = get().favorites
    const exists = favs.some(f => f.menuId === item.menuId)
    const next = exists
      ? favs.filter(f => f.menuId !== item.menuId)
      : [...favs, { ...item, addedAt: new Date().toISOString(), sortOrder: favs.length }]
    saveToStorage(next)
    set({ favorites: next })
  },

  remove: (menuId) => {
    const next = get().favorites.filter(f => f.menuId !== menuId)
    saveToStorage(next)
    set({ favorites: next })
  },

  isFavorite: (menuId) => get().favorites.some(f => f.menuId === menuId),
}))
