import { create } from 'zustand'
import type { BarPlacement, BarSize } from '../../../../shared/contracts'

interface DesktopState {
  details: boolean
  barSize?: BarSize
  placement: BarPlacement
  error: unknown
  setDetails: (details: boolean) => void
  setBarSize: (barSize: BarSize) => void
  setPlacement: (placement: BarPlacement) => void
  setError: (error: unknown) => void
}

export const useDesktopStore = create<DesktopState>((set) => ({
  details: false,
  placement: { popupAbove: true, popupMaxHeight: 280, revision: 0, width: 0, height: 0 },
  error: null,
  setDetails: (details) => set({ details }),
  setBarSize: (barSize) => set({ barSize }),
  setPlacement: (placement) =>
    set((state) => {
      const previous = state.placement
      return previous.popupAbove === placement.popupAbove &&
        previous.popupMaxHeight === placement.popupMaxHeight &&
        previous.revision === placement.revision &&
        previous.width === placement.width &&
        previous.height === placement.height
        ? state
        : { placement }
    }),
  setError: (error) => set({ error }),
}))
