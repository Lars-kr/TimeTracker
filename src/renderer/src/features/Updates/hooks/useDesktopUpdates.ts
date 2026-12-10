import { useEffect } from 'react'
import { useDesktopUpdatesStore } from '../store'

export function useDesktopUpdates() {
  const { state, pending, error, setState, setPending, setError } = useDesktopUpdatesStore()

  useEffect(() => {
    let active = true
    let changed = false
    const unsubscribe = window.timeTracker.updates.subscribe((value) => {
      changed = true
      if (active) setState(value)
    })
    void window.timeTracker.updates.state().then(
      (value) => {
        if (active && !changed) setState(value)
      },
      (failure) => {
        if (active && !changed) setError(failure)
      },
    )
    return () => {
      active = false
      unsubscribe()
    }
  }, [setState, setError])

  async function act() {
    if (useDesktopUpdatesStore.getState().pending) return
    setPending(true)
    setError(null)
    try {
      if (state?.status === 'ready') await window.timeTracker.updates.install()
      else setState(await window.timeTracker.updates.check())
    } catch (failure) {
      setError(failure)
    } finally {
      setPending(false)
    }
  }

  return { state, pending, error, act }
}
