import { QueryClient } from '@tanstack/react-query'

export const workspaceKey = ['workspace'] as const

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: false, refetchOnWindowFocus: false },
    // A timed-out write may have committed. Never retry it automatically.
    mutations: { retry: false },
  },
})

export function refreshWorkspace() {
  return queryClient.invalidateQueries({ queryKey: workspaceKey })
}
