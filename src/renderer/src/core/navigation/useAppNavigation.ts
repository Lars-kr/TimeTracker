import { useIsMutating } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

export function useAppNavigation() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const busy = useIsMutating() > 0
  const goTo = useCallback(
    (path: string) => {
      if (!busy && path !== pathname) void navigate(path)
    },
    [navigate, pathname, busy],
  )
  return { pathname, busy, goTo }
}
