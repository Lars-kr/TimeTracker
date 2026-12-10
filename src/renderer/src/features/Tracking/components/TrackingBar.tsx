import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { GripVertical, Info, Menu, TriangleAlert, Timer, X } from 'lucide-react'
import type {
  BarPlacement,
  BarSize,
  Project,
  SubProject,
  TimeSession,
} from '../../../../../shared/contracts'
import { duration } from '../../../shared/format'
import { BarStartTimeEditor } from './BarStartTimeEditor'

interface Props {
  projects: Project[]
  sessions: TimeSession[]
  busy: boolean
  status?: string
  subProjects: SubProject[]
  placement: BarPlacement
  toggle: (id: string, subProjectId: string | null) => void
  manage: () => void
  details: boolean
  setDetails: (value: boolean) => void
  onSizeChange: (size: BarSize) => void
}
export function TrackingBar({
  projects,
  subProjects,
  placement,
  sessions,
  busy,
  status,
  toggle,
  manage,
  details,
  setDetails,
  onSizeChange,
}: Props) {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(Date.now())
  const shell = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const projectList = useRef<HTMLDivElement>(null)
  const activeProject = useRef<HTMLDivElement>(null)
  const inspection = useRef<HTMLDivElement>(null)
  const startEditor = useRef<HTMLDivElement>(null)
  const [startTarget, setStartTarget] = useState<{ project: Project; session?: TimeSession }>()
  const picker = useRef<HTMLDivElement>(null)
  const pickerAnchor = useRef<HTMLDivElement>(null)
  const [selecting, setSelecting] = useState<string>()
  const [pendingPicker, setPendingPicker] = useState<string>()
  const [bottomAnchored, setBottomAnchored] = useState(false)
  const lastSize = useRef('')
  const revision = useRef(0)
  const [measuredRevision, setMeasuredRevision] = useState(0)
  const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight })
  const focusedPicker = useRef<string | undefined>(undefined)
  const pickerReady =
    placement.revision === measuredRevision &&
    Math.abs(viewport.width - placement.width) <= 1 &&
    Math.abs(viewport.height - placement.height) <= 1
  const open = sessions.find((session) => !session.endedAt)
  const needsReview = sessions.some((session) => session.status === 'NeedsReview')
  const eligible = (projectId: string) =>
    subProjects.filter(
      (child) => child.projectId === projectId && child.isVisible && child.status === 'Open',
    )
  useEffect(() => {
    if (!selecting && !pendingPicker) return
    function dismiss(event: PointerEvent) {
      if (!(event.target as Element).closest('.subproject-picker, .project-button')) {
        setSelecting(undefined)
        setPendingPicker(undefined)
      }
    }
    const blur = () => {
      setSelecting(undefined)
      setPendingPicker(undefined)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      setSelecting(undefined)
      setPendingPicker(undefined)
      pickerAnchor.current
        ?.querySelector<HTMLButtonElement>('.project-button')
        ?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('blur', blur)
    }
  }, [selecting, pendingPicker])
  useEffect(() => {
    const padding = getComputedStyle(shell.current!)
    const collapsedHeight =
      row.current!.getBoundingClientRect().height +
      parseFloat(padding.paddingTop) +
      parseFloat(padding.paddingBottom)
    // Native window sizes can round by a pixel at fractional display scaling.
    if (viewport.height > Math.ceil(collapsedHeight) + 2) return
    if (pendingPicker && !details) {
      setBottomAnchored(placement.popupAbove)
      setSelecting(pendingPicker)
      setPendingPicker(undefined)
    } else if (!selecting) setBottomAnchored(false)
  }, [viewport.height, pendingPicker, details, selecting, placement.popupAbove])
  useEffect(() => {
    if (!selecting) {
      focusedPicker.current = undefined
      return
    }
    if (
      !pickerReady ||
      placement.revision !== revision.current ||
      focusedPicker.current === selecting
    )
      return
    const first =
      picker.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      picker.current?.querySelector<HTMLButtonElement>('button')
    first?.focus({ preventScroll: true })
    focusedPicker.current = selecting
  }, [selecting, pickerReady])
  useEffect(() => {
    if (selecting && !projects.some((project) => project.id === selecting)) setSelecting(undefined)
  }, [selecting, projects])
  useEffect(() => {
    if (!details || !open) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [details, open?.startedAt])

  useLayoutEffect(() => {
    const container = shell.current!
    const bar = row.current!
    let disposed = false
    function measure() {
      if (disposed) return
      const viewportWidth = window.innerWidth,
        viewportHeight = window.innerHeight
      setViewport((previous) =>
        previous.width === viewportWidth && previous.height === viewportHeight
          ? previous
          : { width: viewportWidth, height: viewportHeight },
      )
      const padding = getComputedStyle(container)
      const gap = parseFloat(getComputedStyle(bar).columnGap) || 0
      const children = Array.from(bar.children) as HTMLElement[]
      const naturalWidth = children.reduce(
        (sum, child) =>
          sum +
          (child === projectList.current ? child.scrollWidth : child.getBoundingClientRect().width),
        0,
      )
      const width = Math.ceil(
        Math.max(
          startTarget ? 500 : 0,
          parseFloat(padding.minWidth) || 0,
          naturalWidth +
            gap * Math.max(0, children.length - 1) +
            parseFloat(padding.paddingLeft) +
            parseFloat(padding.paddingRight),
        ),
      )
      const panel = startEditor.current ?? picker.current ?? inspection.current
      const selected = picker.current ? pickerAnchor.current : activeProject.current
      if (panel && selected) {
        const availableWidth =
          container.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight)
        if (panel === picker.current) {
          panel.style.setProperty(
            '--project-button-width',
            `${selected.getBoundingClientRect().width}px`,
          )
        }
        const desiredOffset =
          selected.getBoundingClientRect().left -
          container.getBoundingClientRect().left -
          parseFloat(padding.paddingLeft)
        const maxOffset = Math.max(0, availableWidth - panel.getBoundingClientRect().width)
        panel.style.marginLeft = `${Math.round(Math.max(0, Math.min(desiredOffset, maxOffset)))}px`
      }
      const height = Math.ceil(container.getBoundingClientRect().height)
      const above =
        (picker.current || startEditor.current) && placement.popupAbove
          ? Math.round(
              bar.getBoundingClientRect().top -
                container.getBoundingClientRect().top -
                parseFloat(padding.paddingTop),
            )
          : 0
      const key = width + ':' + height + ':' + above
      if (key !== lastSize.current) {
        lastSize.current = key
        const nextRevision = ++revision.current
        setMeasuredRevision(nextRevision)
        onSizeChange({ width, height, above, revision: nextRevision })
      }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    observer.observe(bar)
    const list = projectList.current
    list?.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    measure()
    void document.fonts.ready.then(measure)
    return () => {
      disposed = true
      observer.disconnect()
      list?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [
    projects,
    subProjects,
    open?.id,
    details,
    selecting,
    startTarget,
    placement.popupAbove,
    placement.popupMaxHeight,
    i18n.language,
    onSizeChange,
  ])

  function choose(projectId: string, subProjectId: string | null) {
    setStartTarget(undefined)
    setSelecting(undefined)
    setPendingPicker(undefined)
    setDetails(false)
    toggle(projectId, subProjectId)
  }
  const popup = selecting && (
    <div
      className={'subproject-picker ' + (placement.popupAbove ? 'above' : 'below')}
      ref={picker}
      role="menu"
      aria-label={t('chooseSubProject')}
      aria-hidden={!pickerReady}
      inert={!pickerReady}
      style={{
        maxHeight: placement.popupMaxHeight,
        visibility: pickerReady ? 'visible' : 'hidden',
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' || event.key === 'Tab') {
          if (event.key === 'Escape') event.preventDefault()
          setSelecting(undefined)
          pickerAnchor.current
            ?.querySelector<HTMLButtonElement>('.project-button')
            ?.focus({ preventScroll: true })
          return
        }
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>('button'),
        )
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
        buttons[next]?.focus()
      }}
    >
      {eligible(selecting).map((child) => (
        <button
          type="button"
          key={child.id}
          role="menuitemradio"
          disabled={busy}
          aria-checked={open?.subProjectId === child.id}
          className={open?.subProjectId === child.id ? 'selected' : ''}
          onClick={() => choose(selecting, child.id)}
        >
          <span>{child.name}</span>
          {open?.subProjectId === child.id && <Timer size={16} aria-hidden="true" />}
        </button>
      ))}
      {open?.projectId === selecting &&
        !eligible(selecting).some((child) => child.id === open.subProjectId) && (
          <button
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => choose(selecting, open.subProjectId)}
          >
            {t('stopCurrentSession')}
          </button>
        )}
    </div>
  )

  return (
    <div className={'timer-shell ' + (bottomAnchored ? 'bottom-anchored' : '')} ref={shell}>
      <div className="timer-bar" ref={row}>
        <span className="drag-handle" title={t('drag')}>
          <GripVertical size={18} aria-hidden="true" />
        </span>
        {projects.length > 0 && (
          <div
            className="timer-projects"
            ref={projectList}
            onWheel={(event) => {
              const list = event.currentTarget
              if (
                list.scrollWidth > list.clientWidth &&
                Math.abs(event.deltaY) > Math.abs(event.deltaX)
              ) {
                list.scrollLeft += event.deltaY
              }
            }}
          >
            {projects.map((project) => (
              <div
                key={project.id}
                ref={(element) => {
                  if (open?.projectId === project.id) activeProject.current = element
                  if (selecting === project.id) pickerAnchor.current = element
                }}
                className={'project-control ' + (open?.projectId === project.id ? 'active' : '')}
                onContextMenu={(event) => {
                  event.preventDefault()
                  if (busy) return
                  setSelecting(undefined)
                  setPendingPicker(undefined)
                  setDetails(false)
                  setBottomAnchored(placement.popupAbove)
                  setStartTarget({
                    project,
                    session: open?.projectId === project.id ? open : undefined,
                  })
                }}
              >
                <button
                  className="project-button"
                  disabled={busy}
                  aria-pressed={open?.projectId === project.id}
                  aria-haspopup={
                    open?.projectId !== project.id && eligible(project.id).length > 1
                      ? 'menu'
                      : undefined
                  }
                  aria-expanded={selecting === project.id}
                  title={project.name + ' · ' + t('rightClickStartTime')}
                  onClick={() => {
                    if (open?.projectId === project.id) {
                      choose(project.id, open.subProjectId)
                      return
                    }
                    const children = eligible(project.id)
                    if (children.length > 1) {
                      if (details) {
                        setPendingPicker(project.id)
                        setDetails(false)
                      } else {
                        setBottomAnchored(placement.popupAbove)
                        setSelecting((current) => (current === project.id ? undefined : project.id))
                      }
                    } else choose(project.id, children[0]?.id ?? null)
                  }}
                >
                  {project.name}
                </button>
                <span className="project-info-slot">
                  {open?.projectId === project.id && (
                    <button
                      className="info-toggle"
                      disabled={busy}
                      aria-label={t('information')}
                      aria-expanded={details}
                      onClick={() => {
                        setStartTarget(undefined)
                        setSelecting(undefined)
                        setPendingPicker(undefined)
                        setBottomAnchored(false)
                        setDetails(!details)
                      }}
                    >
                      <Info size={16} />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
        {!projects.length && (
          <span className="timer-empty" role="status">
            {status ?? t('noProject')}
          </span>
        )}
        {projects.length > 0 && status && (
          <span className="timer-empty" role="status">
            {status}
          </span>
        )}
        <button
          className={'menu-button ' + (needsReview ? 'needs-review' : '')}
          aria-label={t('menu')}
          aria-description={needsReview ? t('reviewNotice') : undefined}
          title={t(needsReview ? 'reviewNotice' : 'menu')}
          onClick={manage}
        >
          {needsReview ? <TriangleAlert size={21} /> : <Menu size={22} />}
        </button>
      </div>
      {popup}
      {startTarget && (
        <div
          className={'bar-start-editor ' + (placement.popupAbove ? 'above' : 'below')}
          ref={startEditor}
          style={{ maxHeight: Math.max(180, placement.popupMaxHeight) }}
        >
          <BarStartTimeEditor
            key={startTarget.project.id}
            project={startTarget.project}
            session={startTarget.session}
            subProjects={eligible(startTarget.project.id)}
            sessions={sessions}
            ready={pickerReady}
            onClose={() => {
              setStartTarget(undefined)
              setBottomAnchored(false)
            }}
          />
        </div>
      )}
      {details && open && (
        <div className="project-detail" ref={inspection}>
          <div className="project-detail-header">
            <div className="project-detail-heading">
              <strong>{open.projectName}</strong>
              {open.subProjectName && <span>{open.subProjectName}</span>}
              {open.category && <span className="muted">{open.category}</span>}
            </div>
            <button
              type="button"
              className="icon-button project-detail-close"
              aria-label={t('dismiss')}
              title={t('dismiss')}
              onClick={() => setDetails(false)}
            >
              <X size={17} />
            </button>
          </div>
          <div className="project-duration">
            <span className="project-duration-label">
              <Timer size={16} aria-hidden="true" />
              {t('sessionDuration', { defaultValue: t('duration') })}
            </span>
            <span className="mono project-duration-value">
              {duration((now - Date.parse(open.startedAt)) / 60000)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
