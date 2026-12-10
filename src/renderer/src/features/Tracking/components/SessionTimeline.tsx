import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Project, TimeSession } from '../../../../../shared/contracts'
import {
  duration,
  formatDate,
  formatDateTime,
  formatTime,
  localInput,
} from '../../../shared/format'
import './session-timeline.css'

interface Props {
  sessions: TimeSession[]
  projects: Project[]
  from: Date
  to: Date
  busy: boolean
  onEdit: (session: TimeSession) => void
}

interface Span {
  session: TimeSession
  start: number
  end: number
}

function projectColor(id: string) {
  return [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
}

export function SessionTimeline({ sessions, projects, from, to, busy, onEdit }: Props) {
  const { t } = useTranslation()
  // Match the displayed Rekkefølge column, including projects hidden from the bar.
  const projectNumbers = new Map(projects.map((project, index) => [project.id, index + 1]))
  const [now, setNow] = useState(Date.now())
  const active = sessions.some((session) => !session.endedAt)
  useEffect(() => {
    setNow(Date.now())
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  const days = new Map<string, Span[]>()
  for (const session of sessions) {
    const start = Math.max(Date.parse(session.startedAt), from.getTime())
    const end = Math.min(session.endedAt ? Date.parse(session.endedAt) : now, to.getTime())
    if (end < start) continue
    const day = new Date(start)
    day.setHours(0, 0, 0, 0)
    while (day.getTime() <= end) {
      const next = new Date(day)
      next.setDate(next.getDate() + 1)
      const left = Math.max(start, day.getTime())
      const right = Math.min(end, next.getTime())
      if (right > left || (start === end && left === start)) {
        const key = localInput(day.toISOString()).slice(0, 10)
        const spans = days.get(key) ?? []
        spans.push({ session, start: left, end: right })
        days.set(key, spans)
      }
      day.setDate(day.getDate() + 1)
    }
  }
  const entries = [...days.entries()].sort(([left], [right]) => right.localeCompare(left))
  return (
    <section className="session-timeline" aria-label={t('sessionTimeline')}>
      <p className="muted timeline-help">{t('sessionTimelineHelp')}</p>
      {!entries.length && <p className="muted">{t('emptySessionsPeriod')}</p>}
      {entries.map(([day, spans]) => (
        <TimelineDay
          key={day}
          day={day}
          spans={spans}
          projectNumbers={projectNumbers}
          busy={busy}
          onEdit={onEdit}
        />
      ))}
    </section>
  )
}

function TimelineDay({
  day,
  spans,
  projectNumbers,
  busy,
  onEdit,
}: {
  day: string
  spans: Span[]
  projectNumbers: Map<string, number>
  busy: boolean
  onEdit: Props['onEdit']
}) {
  const { t } = useTranslation()
  const track = useRef<HTMLDivElement>(null)
  const [trackWidth, setTrackWidth] = useState(580)
  useEffect(() => {
    if (!track.current) return
    const observer = new ResizeObserver(([entry]) => setTrackWidth(entry.contentRect.width))
    observer.observe(track.current)
    return () => observer.disconnect()
  }, [])
  const ordered = [...spans].sort(
    (left, right) => left.start - right.start || left.session.id.localeCompare(right.session.id),
  )
  const first = new Date(Math.min(...ordered.map((span) => span.start)))
  first.setMinutes(0, 0, 0)
  const last = new Date(Math.max(...ordered.map((span) => span.end)))
  last.setHours(last.getHours() + 1, 0, 0, 0)
  const width = Math.max(3600000, last.getTime() - first.getTime())
  const total = ordered.reduce((sum, span) => sum + span.end - span.start, 0)
  const laneEnds: number[] = []
  const placements = ordered.map((span) => {
    const left = ((span.start - first.getTime()) / width) * trackWidth
    const barWidth = Math.max(6, ((span.end - span.start) / width) * trackWidth)
    // Deleted projects have no displayed order; their name remains in the session card.
    const tag = projectNumbers.get(span.session.projectId) ?? '—'
    const tagWidth = Math.max(24, String(tag).length * 9 + 8)
    const center = left + barWidth / 2
    // Reserve both the visible bar and its badge, using the actual track width.
    const reservedStart = Math.min(left, center - tagWidth / 2) - 4
    const reservedEnd = Math.max(left + barWidth, center + tagWidth / 2) + 4
    let lane = laneEnds.findIndex((end) => end <= reservedStart)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = reservedEnd
    return { ...span, lane, tag, tagWidth }
  })
  const ticksTop = laneEnds.length * 72 + 3
  return (
    <div className="timeline-day">
      <div className="timeline-day-heading">
        <strong>{formatDate(day + 'T12:00:00')}</strong>
        <span className="muted mono">{duration(total / 60000)}</span>
      </div>
      <div className="timeline-scroll">
        <div className="timeline-track" ref={track} style={{ height: ticksTop + 29 }}>
          {Array.from({ length: 5 }, (_, index) => (
            <span
              className="timeline-tick"
              key={index}
              style={{ left: index * 25 + '%', top: ticksTop }}
            >
              <span className="timeline-grid-line" style={{ height: ticksTop - 1 }} />
              {formatTime(first.getTime() + (width * index) / 4)}
            </span>
          ))}
          {placements.map(({ session, start, end, lane, tag, tagWidth }) => {
            const color = projectColor(session.projectId)
            const label =
              session.projectName + (session.subProjectName ? ' / ' + session.subProjectName : '')
            const hint =
              label +
              ' · ' +
              formatDateTime(session.startedAt) +
              ' – ' +
              (session.endedAt ? formatTime(session.endedAt) : t('Active')) +
              ' · ' +
              duration((end - start) / 60000)
            return (
              <button
                key={session.id}
                type="button"
                className={'timeline-session ' + session.status}
                style={{
                  left: ((start - first.getTime()) / width) * 100 + '%',
                  width: ((end - start) / width) * 100 + '%',
                  top: 26 + lane * 72,
                  backgroundColor: 'hsl(' + color + ' 30% 29%)',
                  borderColor: 'hsl(' + color + ' 35% 57%)',
                }}
                disabled={busy}
                title={hint}
                aria-label={hint}
                onClick={() => onEdit(session)}
              >
                <span
                  className="timeline-session-number"
                  style={{ width: tagWidth }}
                  aria-hidden="true"
                >
                  {tag}
                </span>
                <span className="timeline-session-name">{label}</span>
              </button>
            )
          })}
        </div>
      </div>
      <ul className="timeline-session-labels">
        {placements.map(({ session, start, end, tag }) => (
          <li key={session.id}>
            <button type="button" disabled={busy} onClick={() => onEdit(session)}>
              <span
                className="timeline-label-number"
                aria-hidden="true"
                style={{
                  backgroundColor: 'hsl(' + projectColor(session.projectId) + ' 30% 29%)',
                  borderColor: 'hsl(' + projectColor(session.projectId) + ' 35% 57%)',
                }}
              >
                {tag}
              </span>
              <span className="timeline-label-text">
                <strong>{session.projectName}</strong>
                {session.subProjectName && <span>{session.subProjectName}</span>}
                <span className="muted mono">
                  {formatTime(start)} – {formatTime(end)} · {t(session.status)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
