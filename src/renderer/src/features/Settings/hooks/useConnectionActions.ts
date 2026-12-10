import { useMutation } from '@tanstack/react-query'
import { queryClient, workspaceKey } from '../../../core/queries/queryClient'
import { startupOptions } from './useStartup'

export function useConnectionActions() {
  const mutation = useMutation({ mutationFn: (action: () => Promise<void>) => action() })
  return {
    error: mutation.error,
    run: async (action: () => Promise<void>) => {
      try {
        await mutation.mutateAsync(action)
      } catch {
        /* The page displays the error without discarding the draft. */
      }
    },
    reload: async () => {
      // A new database must never inherit the previous database's cached rows.
      await queryClient.cancelQueries({ queryKey: workspaceKey })
      await queryClient.cancelQueries({ queryKey: ['databaseConnection'] })
      queryClient.removeQueries({ queryKey: ['databaseConnection'] })
      await queryClient.fetchQuery({ ...startupOptions, staleTime: 0 })
      await queryClient.resetQueries({ queryKey: workspaceKey })
    },
  }
}
