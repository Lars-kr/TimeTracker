import { useIsMutating } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RequestError } from '../../../shared/components/RequestError'
import { ConnectionView } from '../components/ConnectionView'
import { useStartup } from '../hooks/useStartup'
import { useConnectionActions } from '../hooks/useConnectionActions'

export function SettingsPage() {
  const { t } = useTranslation()
  const { data: startup, isConnecting, error } = useStartup()
  const navigate = useNavigate()
  const actions = useConnectionActions()
  const busy = useIsMutating() > 0
  if (!startup) return null
  return (
    <>
      {isConnecting && (
        <p className="muted" role="status">
          {t('connectingDatabase')}
        </p>
      )}
      <RequestError error={actions.error ?? error} />
      <ConnectionView
        initial={startup.settings}
        busy={busy}
        run={actions.run}
        onSaved={async () => {
          await actions.reload()
          await navigate('/', { replace: true })
        }}
      />
    </>
  )
}
