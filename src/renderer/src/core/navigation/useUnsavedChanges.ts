import { useLayoutEffect, useId } from 'react'
import { useNavigationStore } from './store'

export function useUnsavedChanges(dirty: boolean, save?: () => Promise<boolean>) {
  const id = useId()
  useLayoutEffect(() => {
    useNavigationStore.getState().setDirty(id, dirty, save)
    return () => useNavigationStore.getState().setDirty(id, false)
  }, [id, dirty, save])
}
