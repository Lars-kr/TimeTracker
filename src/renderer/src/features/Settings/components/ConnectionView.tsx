import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Database, Search, RefreshCw, Check, Server, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import type { ConnectionSettings, ConnectionTestResult } from '../../../../../shared/contracts'
import { TextInput } from '../../../shared/components/TextInput'
import { Checkbox } from '../../../shared/components/Checkbox'
import { ModalOverlay } from '../../../shared/components/ModalOverlay'
import { useUnsavedChanges } from '../../../core/navigation/useUnsavedChanges'

interface Props {
  initial: ConnectionSettings
  busy: boolean
  run: (action: () => Promise<void>) => Promise<void>
  onSaved: () => Promise<void>
}
export function ConnectionView({ initial, busy, run, onSaved }: Props) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(initial)
  const [savedDraft, setSavedDraft] = useState(initial)
  const dirty = JSON.stringify(draft) !== JSON.stringify(savedDraft)
  useUnsavedChanges(dirty)
  const [testResult, setTestResult] = useState<ConnectionTestResult>()
  const [createOpen, setCreateOpen] = useState(false)
  const [lookupOpen, setLookupOpen] = useState(false)
  const [databases, setDatabases] = useState<string[]>()
  const [query, setQuery] = useState('')
  const [modalError, setModalError] = useState('')
  function update<K extends keyof ConnectionSettings>(key: K, value: ConnectionSettings[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }))
    setTestResult(undefined)
  }
  function errorMessage(reason: unknown) {
    const code = reason instanceof Error ? reason.message.split('Error: ').pop()! : 'requestFailed'
    return t('errors.' + code, { defaultValue: t('errors.requestFailed') })
  }
  async function lookup() {
    setLookupOpen(true)
    setDatabases(undefined)
    setQuery('')
    setModalError('')
    await run(async () => {
      try {
        setDatabases(await window.timeTracker.invoke('listDatabases', draft))
      } catch (reason) {
        setModalError(errorMessage(reason))
      }
    })
  }
  return (
    <>
      <section className="panel connection">
        <div className="panel-heading">
          <div className="heading-icon">
            <Database size={22} />
          </div>
          <div>
            <h2>{t('setupTitle')}</h2>
            <p className="muted">{t('setupSubtitle')}</p>
          </div>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (testResult?.status !== 'connected') return
            void run(async () => {
              await window.timeTracker.invoke('saveConnection', draft)
              setSavedDraft(draft)
              await onSaved()
              toast.success(t('connectionSaved'))
            })
          }}
        >
          <fieldset disabled={busy}>
            <div className="form-section stack">
              <div className="section-label">
                <Server size={15} />
                {t('connectionDetails')}
              </div>
              <div className="grid">
                <TextInput
                  label={t('server')}
                  value={draft.server}
                  maxLength={200}
                  required
                  helpText={t('serverHelp')}
                  onChange={(value) => update('server', value)}
                />
                <TextInput
                  label={t('database')}
                  value={draft.database}
                  maxLength={128}
                  required
                  onChange={(value) => update('database', value)}
                  action={
                    <button
                      type="button"
                      className="icon-button lookup-trigger"
                      aria-label={t('lookupDatabases')}
                      title={t('lookupDatabases')}
                      disabled={
                        busy ||
                        !draft.server.trim() ||
                        (!draft.windowsAuthentication && !draft.username.trim())
                      }
                      onClick={() => {
                        void lookup()
                      }}
                    >
                      <Search size={18} />
                    </button>
                  }
                />
              </div>
            </div>
            <div className="form-section stack">
              <div className="section-label">
                <ShieldCheck size={15} />
                {t('authentication')}
              </div>
              <div className="connection-options">
                <label className="check">
                  <Checkbox
                    checked={draft.windowsAuthentication}
                    onChange={(event) => update('windowsAuthentication', event.target.checked)}
                  />
                  {t('windowsAuth')}
                </label>
                <label className="check">
                  <Checkbox
                    checked={draft.trustServerCertificate}
                    onChange={(event) => update('trustServerCertificate', event.target.checked)}
                  />
                  {t('trustCertificate')}
                </label>
              </div>
              {!draft.windowsAuthentication && (
                <div className="grid">
                  <TextInput
                    label={t('username')}
                    autoComplete="username"
                    value={draft.username}
                    disabled={draft.windowsAuthentication}
                    required={!draft.windowsAuthentication}
                    onChange={(value) => update('username', value)}
                  />
                  <TextInput
                    label={t('password')}
                    type="password"
                    autoComplete="current-password"
                    value={draft.password}
                    placeholder={draft.hasPassword ? t('savedPassword') : ''}
                    disabled={draft.windowsAuthentication}
                    onChange={(value) => update('password', value)}
                  />
                </div>
              )}
            </div>
            <div className="panel-footer actions">
              <button
                type="button"
                onClick={() => {
                  setTestResult(undefined)
                  void run(async () => {
                    const result = await window.timeTracker.invoke('testConnection', draft)
                    setTestResult(result)
                    if (result.status === 'databaseMissing') {
                      setModalError('')
                      setCreateOpen(true)
                    } else toast.success(t('connectionOk'))
                  })
                }}
              >
                {busy ? t('working') : t('test')}
              </button>
              <button
                className="primary"
                type="submit"
                disabled={testResult?.status !== 'connected'}
              >
                {t('saveConnection')}
              </button>
            </div>
          </fieldset>
        </form>
      </section>
      <ModalOverlay
        open={createOpen}
        title={t('createDatabase')}
        busy={busy}
        onClose={() => setCreateOpen(false)}
      >
        <div className="stack">
          <p>
            {t('databaseMissingPrompt', {
              database: draft.database.trim(),
              server: draft.server.trim(),
            })}
          </p>
          {modalError && (
            <p className="error" role="alert">
              {modalError}
            </p>
          )}
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => setCreateOpen(false)}>
              {t('cancel')}
            </button>
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  setModalError('')
                  try {
                    const result = await window.timeTracker.invoke('createDatabase', draft)
                    setTestResult(result)
                    if (result.status === 'connected') {
                      setCreateOpen(false)
                      toast.success(t('databaseCreated'))
                    }
                  } catch (reason) {
                    setModalError(errorMessage(reason))
                  }
                })
              }}
            >
              {busy ? t('working') : t('createDatabase')}
            </button>
          </div>
        </div>
      </ModalOverlay>
      <ModalOverlay
        open={lookupOpen}
        title={t('lookupDatabases')}
        busy={busy}
        onClose={() => setLookupOpen(false)}
      >
        <div className="stack">
          <p className="muted">{t('lookupDescription', { server: draft.server.trim() })}</p>
          <TextInput
            label={t('filterDatabases')}
            type="search"
            value={query}
            onChange={setQuery}
            disabled={busy}
          />
          {modalError ? (
            <p className="error" role="alert">
              {modalError}
            </p>
          ) : !databases ? (
            <p className="muted" role="status">
              {t('loading')}
            </p>
          ) : (
            <div className="database-results">
              {databases
                .filter((name) => name.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
                .map((name) => (
                  <button
                    type="button"
                    className="database-option"
                    key={name}
                    disabled={busy}
                    onClick={() => {
                      update('database', name)
                      setLookupOpen(false)
                    }}
                  >
                    <Database size={17} />
                    <span>{name}</span>
                    {name === draft.database && <Check size={16} />}
                  </button>
                ))}
              {!databases.some((name) =>
                name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
              ) && <p className="empty-state">{t('noDatabases')}</p>}
            </div>
          )}
          <div className="actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void lookup()
              }}
            >
              <RefreshCw size={15} />
              {t('refresh')}
            </button>
            <button type="button" disabled={busy} onClick={() => setLookupOpen(false)}>
              {t('dismiss')}
            </button>
          </div>
        </div>
      </ModalOverlay>
    </>
  )
}
