import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, Save, Trash2, X } from 'lucide-react'
import type {
  Project,
  SubProject,
  SubProjectDraft,
  TimeSession,
  WorkStatus,
} from '../../../../../shared/contracts'
import { TextInput } from '../../../shared/components/TextInput'
import { CustomDropdown } from '../../../shared/components/CustomDropdown'
import { ToggleSwitch } from '../../../shared/components/ToggleSwitch'
import { ModalOverlay } from '../../../shared/components/ModalOverlay'
import { useUnsavedChanges } from '../../../core/navigation/useUnsavedChanges'

type Draft = SubProjectDraft & { id?: string }
interface Props {
  project: Project
  rows: SubProject[]
  sessions: TimeSession[]
  busy: boolean
  error?: string
  onEditingChange: (editing: boolean) => void
  onSave: (draft: SubProjectDraft, id?: string) => Promise<boolean>
  onVisibilityChange: (id: string, isVisible: boolean) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
}

export function SubProjectsView({
  project,
  rows,
  sessions,
  busy,
  error,
  onEditingChange,
  onSave,
  onVisibilityChange,
  onDelete,
}: Props) {
  const { t } = useTranslation()
  const empty = (): Draft => ({ projectId: project.id, name: '', isVisible: true, status: 'Open' })
  const [draft, setDraft] = useState<Draft>(empty)
  const [deleting, setDeleting] = useState<SubProject>()
  const pendingVisibilityIds = useRef(new Set<string>())
  const [pendingVisibility, setPendingVisibility] = useState<Record<string, boolean>>({})
  const nameInput = useRef<HTMLInputElement>(null)
  const focusAfterSave = useRef(false)
  useEffect(() => {
    if (!busy && !draft.id && focusAfterSave.current && nameInput.current) {
      nameInput.current.focus()
      focusAfterSave.current = false
    }
  }, [busy, draft])
  const dirty = !!draft.id || !!draft.name || !draft.isVisible || draft.status !== 'Open'
  const original = rows.find((row) => row.id === draft.id)
  const changed = draft.id
    ? !original ||
      draft.name !== original.name ||
      draft.isVisible !== original.isVisible ||
      draft.status !== original.status ||
      draft.sortOrder !== rows.indexOf(original) + 1
    : !!draft.name || !draft.isVisible || draft.status !== 'Open'
  useUnsavedChanges(changed)
  useEffect(() => {
    onEditingChange(dirty)
    return () => onEditingChange(false)
  }, [dirty, onEditingChange])
  const running = (id: string) =>
    sessions.some((session) => session.subProjectId === id && !session.endedAt)
  const validOrder =
    !draft.id ||
    (Number.isInteger(draft.sortOrder) && draft.sortOrder! >= 1 && draft.sortOrder! <= rows.length)
  async function save() {
    if (busy || !draft.name.trim() || !validOrder) return
    if (await onSave(draft, draft.id)) {
      focusAfterSave.current = true
      setDraft(empty())
    }
  }
  async function toggleVisibility(child: SubProject, isVisible: boolean) {
    if (busy || dirty || running(child.id) || pendingVisibilityIds.current.has(child.id)) return
    pendingVisibilityIds.current.add(child.id)
    setPendingVisibility((current) => ({ ...current, [child.id]: isVisible }))
    try {
      await onVisibilityChange(child.id, isVisible)
    } finally {
      pendingVisibilityIds.current.delete(child.id)
      setPendingVisibility((current) => {
        const next = { ...current }
        delete next[child.id]
        return next
      })
    }
  }
  const editor = (
    <div
      className={'subproject-row subproject-editor ' + (!draft.id ? 'is-new' : '')}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') {
          event.preventDefault()
          void save()
        }
      }}
    >
      <div className="subproject-name-field">
        <TextInput
          label={t('subProjectName')}
          inputRef={nameInput}
          placeholder={t('newSubProject')}
          value={draft.name}
          required
          maxLength={160}
          disabled={busy}
          onChange={(name) => setDraft({ ...draft, name })}
        />
      </div>
      {draft.id && (
        <TextInput
          label={t('sortOrder')}
          type="number"
          value={draft.sortOrder ?? ''}
          min={1}
          max={rows.length}
          required
          disabled={busy}
          error={!validOrder ? t('sortOrderRange', { max: rows.length }) : undefined}
          onChange={(value) => setDraft({ ...draft, sortOrder: value ? Number(value) : undefined })}
        />
      )}
      <ToggleSwitch
        checked={draft.isVisible}
        label={t('subProjectVisibility', { name: draft.name || t('subProject') })}
        disabled={busy || (!!draft.id && running(draft.id))}
        onChange={(isVisible) => setDraft({ ...draft, isVisible })}
      />
      <CustomDropdown
        label={t('workStatus')}
        value={draft.status}
        disabled={busy}
        onChange={(status) => setDraft({ ...draft, status: status as WorkStatus })}
        options={[
          { value: 'Open', label: t('work.Open') },
          { value: 'Complete', label: t('work.Complete') },
        ]}
      />
      <div className="row-actions">
        <button
          type="button"
          className="icon-button subproject-save"
          disabled={busy || !draft.name.trim() || !validOrder}
          onClick={() => {
            void save()
          }}
          aria-label={t('saveSubProject')}
        >
          <Save size={18} />
        </button>
        {dirty && (
          <button
            type="button"
            className="icon-button"
            disabled={busy}
            onClick={() => setDraft(empty())}
            aria-label={t('cancel')}
          >
            <X size={18} />
          </button>
        )}
      </div>
    </div>
  )
  return (
    <div className="subprojects" aria-label={t('subProjects')}>
      {!draft.id && editor}
      {rows.map((child, index) =>
        child.id === draft.id ? (
          <div key={child.id}>{editor}</div>
        ) : (
          <div
            key={child.id}
            className={'subproject-row ' + (child.status === 'Complete' ? 'work-complete' : '')}
          >
            <span className="subproject-name">{child.name}</span>
            <span className="mono muted" title={t('sortOrder')}>
              {index + 1}
            </span>
            <ToggleSwitch
              checked={pendingVisibility[child.id] ?? child.isVisible}
              pending={Object.hasOwn(pendingVisibility, child.id)}
              label={t('subProjectVisibility', { name: child.name })}
              disabled={busy || dirty || running(child.id)}
              onChange={(isVisible) => {
                void toggleVisibility(child, isVisible)
              }}
            />
            <span className={'work-status ' + child.status}>{t('work.' + child.status)}</span>
            <div className="row-actions">
              <button
                type="button"
                className="icon-button"
                disabled={busy || dirty || Object.hasOwn(pendingVisibility, child.id)}
                aria-label={t('editSubProject')}
                onClick={() => setDraft({ ...child, sortOrder: index + 1 })}
              >
                <Pencil size={18} />
              </button>
              <button
                type="button"
                className="icon-button danger-action"
                disabled={
                  busy || dirty || running(child.id) || Object.hasOwn(pendingVisibility, child.id)
                }
                aria-label={t('deleteSubProject')}
                onClick={() => setDeleting(child)}
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ),
      )}
      {!rows.length && <p className="muted subproject-empty">{t('emptySubProjects')}</p>}
      <ModalOverlay
        open={!!deleting}
        title={t('deleteSubProject')}
        busy={busy}
        onClose={() => setDeleting(undefined)}
      >
        <p>{t('deleteSubProjectPrompt', { name: deleting?.name })}</p>
        {error && (
          <p className="error" role="alert">
            {t('errors.' + error, { defaultValue: t('errors.requestFailed') })}
          </p>
        )}
        <div className="actions">
          <button type="button" disabled={busy} onClick={() => setDeleting(undefined)}>
            {t('cancel')}
          </button>
          <button
            type="button"
            className="danger-button"
            disabled={busy}
            onClick={() => {
              if (deleting)
                void onDelete(deleting.id).then((saved) => {
                  if (saved) setDeleting(undefined)
                })
            }}
          >
            {t('deleteSubProject')}
          </button>
        </div>
      </ModalOverlay>
    </div>
  )
}
