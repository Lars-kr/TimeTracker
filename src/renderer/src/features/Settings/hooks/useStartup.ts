import { queryOptions, useQuery } from '@tanstack/react-query'
import type { ConnectionSettings } from '../../../../../shared/contracts'
import { queryClient } from '../../../core/queries/queryClient'

// Include the database and SQL identity, never passwords, in cache scopes.
export function connectionIdentity(settings?: ConnectionSettings) {
  return settings
    ? [
        settings.server.trim(),
        settings.database.trim(),
        settings.windowsAuthentication,
        settings.username.trim(),
      ]
    : null
}

const unavailable = new Error('databaseUnavailable')

export const startupOptions = queryOptions({
  queryKey: ['connection'],
  queryFn: () => window.timeTracker.invoke('startup', undefined),
  staleTime: Infinity,
})

export function useStartup() {
  const configuration = useQuery(startupOptions)
  const saved = configuration.data
  const connection = useQuery({
    queryKey: ['databaseConnection', connectionIdentity(saved?.settings)],
    queryFn: () => window.timeTracker.invoke('connectDatabase', undefined),
    enabled: saved?.configured === true && !saved.connected,
    staleTime: Infinity,
  })
  const connected = saved?.connected === true || connection.data?.connected === true
  return {
    ...configuration,
    data: saved ? { ...saved, connected } : undefined,
    error:
      configuration.error ??
      connection.error ??
      (saved?.configured && !connected && connection.isSuccess ? unavailable : null),
    isConnecting: saved?.configured === true && !connected && connection.isFetching,
    isFetching: configuration.isFetching || connection.isFetching,
  }
}

export function reconnectDatabase() {
  return queryClient.invalidateQueries({ queryKey: ['databaseConnection'] })
}

export async function markDatabaseUnavailable() {
  // A failed live request overrides the last successful connection, including a pending retry.
  await queryClient.cancelQueries({ queryKey: ['databaseConnection'] })
  const saved = queryClient.getQueryData(startupOptions.queryKey)
  if (!saved) return
  queryClient.setQueryData(['databaseConnection', connectionIdentity(saved.settings)], {
    connected: false,
  })
  queryClient.setQueryData(startupOptions.queryKey, { ...saved, connected: false })
}
