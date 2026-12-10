import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Operations, Project, TimeSession } from '../../../../../shared/contracts'
import { formatDateTime, localInput } from '../../../shared/format'
import {
  formatDateRange,
  initialPeriodSelection,
  type PeriodSelection,
} from '../../../shared/dateRange'
import { TextInput } from '../../../shared/components/TextInput'
import { Checkbox } from '../../../shared/components/Checkbox'
import { ModalOverlay } from '../../../shared/components/ModalOverlay'
import { PeriodFilter } from '../../../shared/components/PeriodFilter'
import { DataTable } from '../../../shared/components/DataTable'
import { errorCode } from '../../../shared/errorCode'
import { useSessionSearch } from '../hooks/useSessions'
import { useSessionColumns } from '../columns/useSessionColumns'
import { SessionTimeline } from './SessionTimeline'

export function SessionsView({
  sessions,
  projects,
  busy,
  correct,
  error,
  clearError,
  deleteError,
  clearDeleteError,
  removeSession,
}: {
  sessions: TimeSession[]
  projects: Project[]
  busy: boolean
  error?: string
  clearError: () => void
  deleteError?: string
  clearDeleteError: () => void
  removeSession: (id: string) => Promise<boolean>
  correct: (input: Operations['correctSession']['input']) => Promise<boolean>
}) {
  const { t, i18n } = useTranslation()
  const [timeline, setTimeline] = useState(false)
  const [listSelection, setListSelection] = useState(initialPeriodSelection)
  const [timelineSelection, setTimelineSelection] = useState<PeriodSelection>(() => ({
    ...initialPeriodSelection(),
    period: 'custom',
  }))
  const selection = timeline ? timelineSelection : listSelection
  const setSelection = timeline ? setTimelineSelection : setListSelection
  const { data: result, isPending, error: loadError, range } = useSessionSearch(selection)
  const loading = isPending && !loadError
  const rangeLabel = range ? formatDateRange(range, i18n.language) : ''
  const [editing, setEditing] = useState<TimeSession>()
  const [deleting, setDeleting] = useState<TimeSession>()
  const [startDate, setStartDate] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endDate, setEndDate] = useState('')
  const [endTime, setEndTime] = useState('')
  const [keepRunning, setKeepRunning] = useState(false)
  const [formError, setFormError] = useState('')
  const originalEnd = useRef('')
  const [reason, setReason] = useState('')
  const timeInput = useRef<HTMLInputElement>(null)
  const date = (value: string) => formatDateTime(value, i18n.language)
  const rows = result?.sessions ?? []
  const reviewOutside = sessions.some(
    (session) => session.status === 'NeedsReview' && !rows.some((row) => row.id === session.id),
  )
  function showReviewSessions() {
    const earliest = sessions
      .filter((session) => session.status === 'NeedsReview')
      .reduce(
        (start, session) => (session.startedAt < start ? session.startedAt : start),
        new Date().toISOString(),
      )
    setSelection({
      period: 'custom',
      from: localInput(earliest).slice(0, 10),
      to: localInput(new Date().toISOString()).slice(0, 10),
    })
  }
  const columns = useSessionColumns()
  function closeEditor() {
    setEditing(undefined)
    setFormError('')
    clearError()
  }
  function editSession(session: TimeSession) {
    clearError()
    originalEnd.current = session.endedAt ?? new Date().toISOString()
    const local = localInput(originalEnd.current)
    const start = localInput(session.startedAt)
    setEditing(session)
    setStartDate(start.slice(0, 10))
    setStartTime(start.slice(11, 16))
    setEndDate(local.slice(0, 10))
    setEndTime(local.slice(11, 16))
    setKeepRunning(!session.endedAt)
    setFormError('')
    setReason('')
  }
  function deleteSession(session: TimeSession) {
    closeEditor()
    clearDeleteError()
    setDeleting(session)
  }
  return (
    <>
      <DataTable
        className="sessions-table"
        mode="editable"
        title={t('sessions')}
        headingActions={
          <div className="periods session-view-switch" role="group" aria-label={t('sessionView')}>
            <button
              type="button"
              className={!timeline ? 'selected' : ''}
              aria-pressed={!timeline}
              onClick={() => setTimeline(false)}
            >
              {t('sessionList')}
            </button>
            <button
              type="button"
              className={timeline ? 'selected' : ''}
              aria-pressed={timeline}
              onClick={() => setTimeline(true)}
            >
              {t('sessionTimeline')}
            </button>
          </div>
        }
        rows={rows}
        columns={columns}
        getRowId={(session) => session.id}
        busy={busy || loading}
        loading={loading}
        emptyMessage={t('emptySessionsPeriod')}
        error={
          loadError
            ? t('errors.' + errorCode(loadError), { defaultValue: t('errors.requestFailed') })
            : undefined
        }
        description={
          <>
            {!loadError && <p>{rangeLabel}</p>}
            <p>{t('sessionHelp')}</p>
          </>
        }
        toolbar={
          <PeriodFilter
            value={selection}
            onChange={setSelection}
            disabled={busy}
            showPresets={!timeline}
          />
        }
        notice={
          !loading && !loadError && reviewOutside ? (
            <button className="notice review-link" onClick={showReviewSessions}>
              {t('reviewNotice')}
            </button>
          ) : undefined
        }
        body={
          timeline ? (
            loading ? (
              <p className="session-view-message" role="status">
                {t('loading')}
              </p>
            ) : loadError ? (
              <p className="error session-view-message" role="alert">
                {t('errors.' + errorCode(loadError), { defaultValue: t('errors.requestFailed') })}
              </p>
            ) : range ? (
              <SessionTimeline
                sessions={rows}
                projects={projects}
                from={range.start}
                to={range.end}
                busy={busy}
                onEdit={editSession}
              />
            ) : undefined
          ) : undefined
        }
        footer={
          !loading && !loadError && result?.hasMore
            ? t('sessionsLimited', { count: 200 })
            : undefined
        }
        onEditRow={editSession}
        onDeleteRow={deleteSession}
        rowAction={{
          isEnabled: () => true,
          onActivate: editSession,
          label: (session) =>
            t('edit') + ': ' + session.projectName + ' · ' + date(session.startedAt),
        }}
        actionLabels={{ edit: t('edit'), delete: t('deleteSession') }}
      />
      <ModalOverlay
        open={!!editing}
        title={t('edit')}
        busy={busy}
        initialFocusRef={timeInput}
        onClose={closeEditor}
      >
        {editing && (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault()
              // Preserve seconds and offsets when a displayed minute has not changed.
              const instant = (date: string, time: string, original: string) => {
                const local = localInput(original)
                return date === local.slice(0, 10) && time === local.slice(11, 16)
                  ? new Date(original)
                  : new Date(date + 'T' + time)
              }
              const start = instant(startDate, startTime, editing.startedAt)
              const end = keepRunning ? null : instant(endDate, endTime, originalEnd.current)
              const now = Date.now()
              if (
                !Number.isFinite(start.getTime()) ||
                start.getTime() > now ||
                (end && (!Number.isFinite(end.getTime()) || end.getTime() > now || end < start))
              ) {
                setFormError('invalidCorrection')
                return
              }
              setFormError('')
              void correct({
                id: editing.id,
                startedAt: start.toISOString(),
                endedAt: end?.toISOString() ?? null,
                reason,
              }).then((saved) => {
                if (saved) closeEditor()
              })
            }}
          >
            <strong>
              {editing.projectName}
              {editing.subProjectName ? ' / ' + editing.subProjectName : ''} ·{' '}
              {date(editing.startedAt)}
            </strong>
            {(formError || error) && (
              <p className="error" role="alert">
                {t('errors.' + (formError || error), { defaultValue: t('errors.requestFailed') })}
              </p>
            )}
            <fieldset disabled={busy} className="stack">
              <div className="correction-times">
                <TextInput
                  label={t('startDate')}
                  type="date"
                  value={startDate}
                  max={keepRunning ? localInput(new Date().toISOString()).slice(0, 10) : endDate}
                  required
                  onChange={setStartDate}
                />
                <TextInput
                  label={t('startTime')}
                  type="time"
                  inputRef={timeInput}
                  value={startTime}
                  required
                  onChange={setStartTime}
                />
              </div>
              {!editing.endedAt && (
                <label className="check">
                  <Checkbox
                    checked={keepRunning}
                    onChange={(event) => setKeepRunning(event.target.checked)}
                  />
                  {t('keepTimerRunning')}
                </label>
              )}
              {!keepRunning && (
                <div className="correction-times">
                  <TextInput
                    label={t('endDate')}
                    type="date"
                    value={endDate}
                    min={startDate}
                    max={localInput(new Date().toISOString()).slice(0, 10)}
                    required
                    onChange={setEndDate}
                  />
                  <TextInput
                    label={t('endTime')}
                    type="time"
                    value={endTime}
                    required
                    onChange={setEndTime}
                  />
                </div>
              )}
              <TextInput label={t('reason')} value={reason} maxLength={500} onChange={setReason} />
              <div className="actions">
                <button
                  type="button"
                  className="danger-button"
                  onClick={() => deleteSession(editing)}
                >
                  {t('deleteSession')}
                </button>
                <button type="button" onClick={closeEditor}>
                  {t('cancel')}
                </button>
                <button className="primary">{t('saveCorrection')}</button>
              </div>
            </fieldset>
          </form>
        )}
      </ModalOverlay>
      <ModalOverlay
        open={!!deleting}
        title={t('deleteSession')}
        busy={busy}
        onClose={() => {
          setDeleting(undefined)
          clearDeleteError()
        }}
      >
        {deleting && (
          <div className="stack">
            <p>
              {t('deleteSessionPrompt', {
                name: deleting.projectName,
                started: date(deleting.startedAt),
              })}
            </p>
            {!deleting.endedAt && <p>{t('deleteActiveSession')}</p>}
            {deleteError && (
              <p className="error" role="alert">
                {t('errors.' + deleteError, { defaultValue: t('errors.requestFailed') })}
              </p>
            )}
            <div className="actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDeleting(undefined)
                  clearDeleteError()
                }}
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => {
                  void removeSession(deleting.id).then((saved) => {
                    if (saved) setDeleting(undefined)
                  })
                }}
              >
                {t('deleteSession')}
              </button>
            </div>
          </div>
        )}
      </ModalOverlay>
    </>
  )
}
