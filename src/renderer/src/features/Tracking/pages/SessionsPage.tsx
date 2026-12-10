import { useIsMutating } from '@tanstack/react-query'
import { RequestError } from '../../../shared/components/RequestError'
import { errorCode } from '../../../shared/errorCode'
import { useProjects } from '../../Projects/hooks/useProjects'
import { SessionsView } from '../components/SessionsView'
import { useCorrectSession, useDeleteSession, useSessions } from '../hooks/useSessions'

export function SessionsPage() {
  const sessions = useSessions()
  const projects = useProjects()
  const correction = useCorrectSession()
  const deletion = useDeleteSession()
  const busy = useIsMutating() > 0
  return (
    <>
      <RequestError error={sessions.error ?? projects.error} />
      <SessionsView
        sessions={sessions.data ?? []}
        projects={projects.data ?? []}
        busy={busy}
        error={correction.error ? errorCode(correction.error) : undefined}
        clearError={correction.reset}
        deleteError={deletion.error ? errorCode(deletion.error) : undefined}
        clearDeleteError={deletion.reset}
        removeSession={async (id) => {
          try {
            await deletion.mutateAsync(id)
            return true
          } catch {
            return false
          }
        }}
        correct={async (input) => {
          try {
            await correction.mutateAsync(input)
            return true
          } catch {
            return false
          }
        }}
      />
    </>
  )
}
