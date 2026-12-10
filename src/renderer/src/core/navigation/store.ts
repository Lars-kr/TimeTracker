import { create } from 'zustand'

interface NavigationState {
  dirtyEditors: Record<string, true>
  autoSaveEditors: Record<string, () => Promise<boolean>>
  setDirty: (id: string, dirty: boolean, save?: () => Promise<boolean>) => void
}

export const useNavigationStore = create<NavigationState>((set) => ({
  dirtyEditors: {},
  autoSaveEditors: {},
  setDirty: (id, dirty, save) =>
    set((state) => {
      const dirtyEditors = { ...state.dirtyEditors }
      const autoSaveEditors = { ...state.autoSaveEditors }
      if (dirty) dirtyEditors[id] = true
      else delete dirtyEditors[id]
      if (dirty && save) autoSaveEditors[id] = save
      else delete autoSaveEditors[id]
      return { dirtyEditors, autoSaveEditors }
    }),
}))
