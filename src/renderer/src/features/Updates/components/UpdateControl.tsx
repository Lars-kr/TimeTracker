import { Check, Download, RefreshCw, RotateCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useIsMutating } from '@tanstack/react-query'
import { useNavigationStore } from '../../../core/navigation/store'
import { useDesktopUpdates } from '../hooks/useDesktopUpdates'

export function UpdateControl() {
  const { t } = useTranslation()
  const { state, pending, error, act } = useDesktopUpdates()
  const dirty = useNavigationStore((value) => Object.keys(value.dirtyEditors).length > 0)
  const writing = useIsMutating() > 0
  const status = state?.status
  const needsSave = status === 'ready' && (dirty || writing)
  const disabled =
    pending ||
    needsSave ||
    (!state && !error) ||
    ['disabled', 'current', 'checking', 'downloading', 'installing'].includes(status ?? '')
  const key = error ? 'retry' : status === 'disabled' ? 'current' : (status ?? 'checking')
  const Icon =
    status === 'ready' || status === 'installing'
      ? RotateCw
      : status === 'downloading'
        ? Download
        : status === 'current' || status === 'disabled'
          ? Check
          : RefreshCw
  const description = needsSave
    ? t('updates.saveChanges')
    : error || status === 'error'
      ? t('updates.failed', {
          message: error instanceof Error ? error.message : (state?.errorMessage ?? ''),
        })
      : status === 'disabled' || status === 'current'
        ? t('updates.currentHint')
        : status === 'ready'
          ? t('updates.readyHint', { version: state?.availableVersion })
          : t('updates.' + key, { percent: state?.percent ?? 0 })
  const hint =
    (error || status === 'error') && state?.logPath
      ? description + '\n' + t('updates.logHint', { path: state.logPath })
      : description

  return (
    <div className="desktop-updates">
      <span className="desktop-version" title={t('updates.version')}>
        {state ? `v${state.version}` : '—'}
      </span>
      <button
        type="button"
        className={'desktop-update-button' + (status === 'ready' ? ' primary' : '')}
        disabled={disabled}
        title={hint}
        aria-label={hint}
        onClick={() => void act()}
      >
        <Icon size={15} aria-hidden="true" />
        <span aria-live="polite">{t('updates.' + key, { percent: state?.percent ?? 0 })}</span>
      </button>
    </div>
  )
}
