import { useEffect } from 'react'
import type { BarSize } from '../../../../shared/contracts'
import { useDesktopStore } from './store'

export function useDesktopView(view: 'bar' | 'details' | 'management', size?: BarSize) {
  useEffect(() => {
    if (view !== 'management' && !size) return
    let current = true
    const { setPlacement, setError } = useDesktopStore.getState()
    void window.timeTracker
      .setView(view, size)
      .then((placement) => {
        if (current) {
          setPlacement(placement)
          setError(null)
        }
      })
      .catch((error) => {
        if (current) setError(error)
      })
    return () => {
      current = false
    }
  }, [view, size])
}
