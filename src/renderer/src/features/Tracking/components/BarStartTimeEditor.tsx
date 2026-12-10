import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Project, SubProject, TimeSession } from '../../../../../shared/contracts'
import { formatDateTime, formatTime, localInput } from '../../../shared/format'
import { TextInput } from '../../../shared/components/TextInput'
import { errorCode } from '../../../shared/errorCode'
import { useCorrectSession, useToggleProject } from '../hooks/useSessions'

interface Props {
  project: Project
  session?: TimeSession
  subProjects: SubProject[]
  sessions: TimeSession[]
  ready: boolean
  onClose: () => void
}

export function BarStartTimeEditor({
  project,
  session,
  subProjects,
  sessions,
  ready,
  onClose,
}: Props) {
  const { t } = useTranslation()
  const [anchor] = useState(Date.now)
  const [original] = useState(() => session?.startedAt ?? new Date(anchor).toISOString())
  const [date, setDate] = useState(() => localInput(original).slice(0, 10))
  const [time, setTime] = useState(() => localInput(original).slice(11, 16))
  const [exact, setExact] = useState<string | undefined>(original)
  const previous = sessions
    .filter(
      (item) =>
        item.id !== session?.id && item.endedAt && Date.parse(item.endedAt) <= Date.parse(original),
    )
    .sort((left, right) => Date.parse(right.endedAt!) - Date.parse(left.endedAt!))[0]
  const dayStart = new Date(anchor)
  dayStart.setHours(0, 0, 0, 0)
  const rangeStart = previous?.endedAt
    ? Date.parse(previous.endedAt)
    : Math.min(dayStart.getTime(), Date.parse(original))
  const [child, setChild] = useState(
    session?.subProjectId ?? (subProjects.length === 1 ? subProjects[0].id : ''),
  )
  const [validation, setValidation] = useState('')
  const start = useToggleProject()
  const correction = useCorrectSession()
  const busy = start.isPending || correction.isPending
  const error =
    validation ||
    (start.error || correction.error ? errorCode(start.error ?? correction.error) : '')
  const timeInput = useRef<HTMLInputElement>(null)
  const focused = useRef(false)
  useEffect(() => {
    if (ready && !focused.current) {
      timeInput.current?.focus({ preventScroll: true })
      focused.current = true
    }
  }, [ready])

  const selected =
    exact && date === localInput(exact).slice(0, 10) && time === localInput(exact).slice(11, 16)
      ? new Date(exact)
      : new Date(date + 'T' + time)
  const sliderValue = Math.min(anchor, Math.max(rangeStart, selected.getTime()))
  function changeTime(value: string) {
    setTime(value)
    setExact(undefined)
    setValidation('')
    start.reset()
    correction.reset()
  }
  function chooseInstant(value: string) {
    const local = localInput(value)
    setDate(local.slice(0, 10))
    changeTime(local.slice(11, 16))
    setExact(value)
  }

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault()
        if (busy) return
        if (!Number.isFinite(selected.getTime()) || selected.getTime() > Date.now()) {
          setValidation('invalidCorrection')
          return
        }
        const save = session
          ? correction.mutateAsync({
              id: session.id,
              startedAt: selected.toISOString(),
              endedAt: null,
              reason: '',
            })
          : start.mutateAsync({
              projectId: project.id,
              subProjectId: child || null,
              startedAt: selected.toISOString(),
            })
        void save.then(onClose).catch(() => {
          /* Keep the chosen time and display the error here. */
        })
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (!busy) onClose()
        }
      }}
    >
      <strong>
        {t('setStartTime')} · {project.name}
      </strong>
      {error && (
        <p className="error" role="alert">
          {t('errors.' + error, { defaultValue: t('errors.requestFailed') })}
        </p>
      )}
      <fieldset disabled={busy} className="stack">
        <div className="correction-times">
          <TextInput
            label={t('startDate')}
            type="date"
            value={date}
            max={localInput(new Date().toISOString()).slice(0, 10)}
            required
            onChange={(value) => {
              setDate(value)
              setExact(undefined)
              setValidation('')
              start.reset()
              correction.reset()
            }}
          />
          <TextInput
            label={t('startTime')}
            type="time"
            inputRef={timeInput}
            value={time}
            required
            onChange={changeTime}
          />
        </div>
        {!session && subProjects.length > 0 && (
          <label>
            {t('subProject')}
            <select required value={child} onChange={(event) => setChild(event.target.value)}>
              <option value="" disabled>
                {t('chooseSubProject')}
              </option>
              {subProjects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {previous?.endedAt ? (
          <div className="previous-task">
            <p>
              {t('previousTaskEnd', {
                name:
                  previous.projectName +
                  (previous.subProjectName ? ' / ' + previous.subProjectName : ''),
                time: formatDateTime(previous.endedAt),
              })}
            </p>
            <button type="button" onClick={() => chooseInstant(previous.endedAt!)}>
              {t('usePreviousTaskEnd')}
            </button>
          </div>
        ) : (
          <p className="muted">
            {t('startTimeRangeFrom', { time: formatDateTime(new Date(rangeStart).toISOString()) })}
          </p>
        )}
        <label className="start-time-slider">
          {t('dragStartTime')}
          <input
            type="range"
            min={rangeStart}
            max={anchor}
            step={60000}
            value={Number.isFinite(sliderValue) ? sliderValue : anchor}
            disabled={busy || rangeStart >= anchor}
            aria-valuetext={
              Number.isFinite(selected.getTime()) ? formatDateTime(selected.toISOString()) : ''
            }
            onChange={(event) => {
              chooseInstant(new Date(Number(event.target.value)).toISOString())
            }}
          />
          <span className="slider-times">
            <span>{formatTime(rangeStart)}</span>
            <span>{formatTime(anchor)}</span>
          </span>
        </label>
        <div className="actions">
          <button type="button" onClick={onClose}>
            {t('cancel')}
          </button>
          <button type="submit" className="primary">
            {t(session ? 'saveCorrection' : 'startSession')}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
