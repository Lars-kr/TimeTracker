import { create } from 'zustand'
import type { UpdateState } from '../../../../shared/updates'

interface DesktopUpdatesState {
  state: UpdateState | null
  pending: boolean
  error: unknown
  setState: (state: UpdateState) => void
  setPending: (pending: boolean) => void
  setError: (error: unknown) => void
}

export const useDesktopUpdatesStore = create<DesktopUpdatesState>((set) => ({
  state: null,
  pending: false,
  error: null,
  setState: (state) => set({ state, error: null }),
  setPending: (pending) => set({ pending }),
  setError: (error) => set({ error }),
}))
