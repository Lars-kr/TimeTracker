import { useEffect, useMemo } from 'react'
import { useIsMutating } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router-dom'
import { useDesktopStore } from '../../../core/desktop/store'
import { useDesktopView } from '../../../core/desktop/useDesktopView'
import { useAppNavigation } from '../../../core/navigation/useAppNavigation'
import { refreshWorkspace } from '../../../core/queries/queryClient'
import { errorCode } from '../../../shared/errorCode'
import { useProjects, useSubProjects } from '../../Projects/hooks/useProjects'
import {
  markDatabaseUnavailable,
  reconnectDatabase,
  useStartup,
} from '../../Settings/hooks/useStartup'
import { TrackingBar } from '../components/TrackingBar'
import { useSessions, useToggleProject } from '../hooks/useSessions'

export function TrackingPage() {
  const { t } = useTranslation()
  const startup = useStartup()
  const projects = useProjects()
  const subProjects = useSubProjects()
  const sessions = useSessions()
  const toggle = useToggleProject()
  const { goTo } = useAppNavigation()
  const mutating = useIsMutating() > 0
  const details = useDesktopStore((state) => state.details)
  const barSize = useDesktopStore((state) => state.barSize)
  const placement = useDesktopStore((state) => state.placement)
  const desktopError = useDesktopStore((state) => state.error)
  const setDetails = useDesktopStore((state) => state.setDetails)
  const setBarSize = useDesktopStore((state) => state.setBarSize)
  const error =
    toggle.error ??
    startup.error ??
    projects.error ??
    subProjects.error ??
    sessions.error ??
    desktopError
  const reads = [projects, subProjects, sessions]
  const connectionFailed = [startup.error, toggle.error, ...reads.map((query) => query.error)].some(
    (reason) => ['databaseUnavailable', 'setupRequired'].includes(errorCode(reason)),
  )
  const connected = startup.data?.connected === true
  const busy =
    mutating ||
    !connected ||
    reads.some(
      (query) => !query.data || query.isPlaceholderData || query.isFetching || query.isError,
    )
  const status = !connected
    ? t(startup.isConnecting ? 'connectingDatabase' : 'waitingForConnection')
    : reads.some((query) => !query.data || query.isPlaceholderData)
      ? t('loading')
      : undefined
  const review = sessions.data?.some((session) => session.status === 'NeedsReview')
  const visibleProjects = useMemo(
    () => (projects.data ?? []).filter((project) => project.isVisible && project.status === 'Open'),
    [projects.data],
  )
  useEffect(() => {
    if (connectionFailed) void markDatabaseUnavailable()
  }, [connectionFailed])

  const needsSetup = !!startup.data && (connectionFailed || (!connected && !startup.isConnecting))
  // An empty project list still renders the bar; only setup redirects skip resizing.
  useDesktopView(details ? 'details' : 'bar', needsSetup ? undefined : barSize)

  if (needsSetup) return <Navigate to="/settings" replace />
  return (
    <>
      <TrackingBar
        projects={visibleProjects}
        subProjects={subProjects.data ?? []}
        sessions={sessions.data ?? []}
        busy={busy}
        status={status}
        placement={placement}
        details={details}
        setDetails={setDetails}
        onSizeChange={setBarSize}
        manage={() => goTo(review ? '/sessions' : '/projects')}
        toggle={(projectId, subProjectId) => toggle.mutate({ projectId, subProjectId })}
      />
      {error && (
        <button
          className="bar-error"
          disabled={mutating}
          onClick={() => {
            toggle.reset()
            void reconnectDatabase()
            void refreshWorkspace()
          }}
        >
          {t('errors.' + errorCode(error), { defaultValue: t('errors.requestFailed') })}
        </button>
      )}
    </>
  )
}
