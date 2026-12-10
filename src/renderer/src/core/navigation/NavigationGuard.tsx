import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { Outlet, useBlocker } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ModalOverlay } from '../../shared/components/ModalOverlay'
import { useNavigationStore } from './store'

export function NavigationGuard() {
  const { t } = useTranslation()
  const busy = useIsMutating() > 0
  const saving = useRef(false)
  const manualChanges = useNavigationStore((state) =>
    Object.keys(state.dirtyEditors).some((id) => !state.autoSaveEditors[id]),
  )
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      Object.keys(useNavigationStore.getState().dirtyEditors).length > 0 &&
      currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (blocker.state !== 'blocked' || manualChanges || saving.current) return
    saving.current = true
    const saves = Object.values(useNavigationStore.getState().autoSaveEditors)
    void Promise.all(saves.map((save) => save()))
      .then(
        (results) => (results.every(Boolean) ? blocker.proceed() : blocker.reset()),
        () => blocker.reset(),
      )
      .finally(() => {
        saving.current = false
      })
  }, [blocker, manualChanges])
  return (
    <>
      <Outlet />
      <ModalOverlay
        open={blocker.state === 'blocked' && manualChanges}
        title={t('unsavedChanges')}
        busy={busy}
        onClose={() => blocker.reset?.()}
      >
        <p>{t('discardChangesPrompt')}</p>
        <div className="actions">
          <button type="button" disabled={busy} onClick={() => blocker.reset?.()}>
            {t('cancel')}
          </button>
          <button type="button" disabled={busy} onClick={() => blocker.proceed?.()}>
            {t('discardChanges')}
          </button>
        </div>
      </ModalOverlay>
    </>
  )
}
