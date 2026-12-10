import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useStartup } from '../../features/Settings/hooks/useStartup'
import { RequestError } from '../../shared/components/RequestError'
import { useDesktopView } from '../desktop/useDesktopView'
import { NavigationGuard } from '../navigation/NavigationGuard'
import { queryClient } from '../queries/queryClient'

function StartupFailure({ error, busy }: { error: unknown; busy: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  useDesktopView('management')
  return (
    <div className="management">
      <main>
        <div className="content-width main-content">
          <h1>{t('app')}</h1>
          <RequestError error={error} />
          <div className="actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void queryClient.refetchQueries({ type: 'active' })
              }}
            >
              {t(busy ? 'loading' : 'refresh')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void navigate('/settings')
              }}
            >
              {t('settings')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void window.timeTracker.quit()
              }}
            >
              {t('quitApplication')}
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}

/** Only local configuration gates routing. Pages own their live data and loading states. */
export function ApplicationLayout() {
  const startup = useStartup()
  if (startup.isPending) return null
  if (!startup.data) return <StartupFailure error={startup.error} busy={startup.isFetching} />
  return <NavigationGuard />
}
