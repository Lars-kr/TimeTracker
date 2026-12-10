import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Toaster } from 'react-hot-toast'
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Clock3,
  Database,
  FolderOpen,
  Power,
  Timer,
  X,
} from 'lucide-react'
import { useDesktopView } from '../../core/desktop/useDesktopView'
import { useDesktopStore } from '../../core/desktop/store'
import { useAppNavigation } from '../../core/navigation/useAppNavigation'
import { useStartup } from '../../features/Settings/hooks/useStartup'
import { useSessions } from '../../features/Tracking/hooks/useSessions'
import { LanguageSelector } from '../components/LanguageSelector'
import { RequestError } from '../components/RequestError'
import { UpdateControl } from '../../features/Updates/components/UpdateControl'

const tabs = [
  { path: '/projects', label: 'projects', icon: FolderOpen },
  { path: '/sessions', label: 'sessions', icon: Timer },
  { path: '/reports', label: 'reports', icon: ChartNoAxesCombined },
  { path: '/settings', label: 'settings', icon: Database },
]

export function ManagementLayout() {
  const { t } = useTranslation()
  const { pathname, busy, goTo } = useAppNavigation()
  const { data: startup } = useStartup()
  const { data: sessions } = useSessions()
  const desktopError = useDesktopStore((state) => state.error)
  const review = sessions?.some((session) => session.status === 'NeedsReview')
  const connected = startup?.connected === true
  useDesktopView('management')
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || busy || !connected) return
      if (
        document.querySelector(
          'dialog[open], [role="combobox"][aria-expanded="true"], [aria-haspopup="menu"][aria-expanded="true"]',
        )
      )
        return
      event.preventDefault()
      goTo('/bar')
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [busy, connected, goTo])

  return (
    <div className="management">
      <Toaster
        position="bottom-right"
        toastOptions={{
          duration: 3500,
          className: 'app-toast',
          success: { iconTheme: { primary: '#74b7c1', secondary: '#20252b' } },
        }}
      />
      <header className="titlebar">
        <div className="content-width titlebar-content">
          <span className="wordmark">
            <Clock3 size={21} />
            {t('app')}
          </span>
          <span className="title-spacer" />
          <UpdateControl />
          <LanguageSelector />
          <button
            className="icon-button"
            aria-label={t('closeManagement')}
            title={t('closeManagement')}
            disabled={!connected}
            aria-disabled={busy || !connected}
            onClick={() => goTo('/bar')}
          >
            <X size={17} />
          </button>
        </div>
      </header>
      <nav className="management-nav">
        <div className="content-width nav-content">
          {tabs.map(({ path, label, icon: Icon }) => (
            <button
              key={path}
              disabled={path !== '/settings' && !connected}
              aria-disabled={busy || (path !== '/settings' && !connected)}
              aria-current={pathname === path ? 'page' : undefined}
              className={pathname === path ? 'selected' : ''}
              onClick={() => goTo(path)}
            >
              <Icon size={16} />
              {t(label)}
            </button>
          ))}
          <span className="title-spacer" />
          <button
            type="button"
            className="project-line-button"
            disabled={!connected}
            aria-disabled={busy || !connected}
            onClick={() => goTo('/bar')}
          >
            <ArrowUpRight size={18} />
            {t('goToProjectLine')}
          </button>
        </div>
      </nav>
      <main className={pathname === '/settings' ? undefined : 'list-page'}>
        <div className="content-width main-content">
          <RequestError error={desktopError} />
          {review && pathname !== '/sessions' && (
            <button
              className="notice review-link"
              aria-disabled={busy}
              onClick={() => goTo('/sessions')}
            >
              {t('reviewNotice')}
            </button>
          )}
          <Outlet />
        </div>
      </main>
      <footer className="management-footer">
        <div className="content-width management-footer-content">
          <button
            type="button"
            className="quit-application"
            aria-disabled={busy}
            onClick={() => {
              if (busy) return
              void window.timeTracker.quit()
            }}
          >
            <Power size={18} />
            {t('quitApplication')}
          </button>
        </div>
      </footer>
    </div>
  )
}
