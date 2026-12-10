import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tags, Trash2 } from 'lucide-react'
import type {
  Project,
  ProjectDraft,
  SubProject,
  SubProjectDraft,
  TimeSession,
} from '../../../../../shared/contracts'
import { SubProjectsView } from './SubProjectsView'
import { CategoriesDialog } from './CategoriesDialog'
import { CustomDropdown } from '../../../shared/components/CustomDropdown'
import { ModalOverlay } from '../../../shared/components/ModalOverlay'
import { DataTable, type DataTableSort } from '../../../shared/components/DataTable'
import { useUnsavedChanges } from '../../../core/navigation/useUnsavedChanges'
import { useProjectEditor } from '../hooks/useProjectEditor'
import { useProjectColumns } from '../columns/useProjectColumns'
import type { ProjectEditorDraft } from '../types/projectEditor'

interface Props {
  projects: Project[]
  categories?: string[]
  activeProjectIds: string[]
  busy: boolean
  refreshDisabled?: boolean
  error?: string
  subProjects: SubProject[]
  sessions: TimeSession[]
  clearError: () => void
  onRefresh: () => Promise<void>
  onSave: (draft: ProjectDraft, id?: string) => Promise<boolean>
  onAutoSave: (draft: ProjectDraft, id: string) => Promise<boolean>
  onVisibilityChange: (project: Project, isVisible: boolean) => Promise<boolean>
  onDelete: (id: string) => Promise<boolean>
  onSaveSubProject: (draft: SubProjectDraft, id?: string) => Promise<boolean>
  onSubProjectVisibilityChange: (id: string, isVisible: boolean) => Promise<boolean>
  onDeleteSubProject: (id: string) => Promise<boolean>
}

export function ProjectsTable({
  projects,
  categories,
  subProjects,
  sessions,
  activeProjectIds,
  busy,
  refreshDisabled,
  error,
  clearError,
  onRefresh,
  onSave,
  onAutoSave,
  onVisibilityChange,
  onDelete,
  onSaveSubProject,
  onSubProjectVisibilityChange,
  onDeleteSubProject,
}: Props) {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<DataTableSort>({ key: 'sortOrder', direction: 'asc' })
  const [visibility, setVisibility] = useState('all')
  const [deleting, setDeleting] = useState<Project>()
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [expanded, setExpanded] = useState<string>()
  const [editingChildren, setEditingChildren] = useState(false)
  const pendingVisibilityIds = useRef(new Set<string>())
  const [pendingVisibility, setPendingVisibility] = useState<Record<string, boolean>>({})
  const editor = useProjectEditor({
    projects,
    busy,
    onSave,
    onAutoSave,
    clearError,
  })
  const { draft, setDraft, save, edit, explainInvalidSave } = editor

  useUnsavedChanges(editor.dirty, editor.saveBeforeLeave)

  const searched = query.trim().toLocaleLowerCase(i18n.language)

  useEffect(() => {
    if (!searched || editingChildren || draft) return

    const matching = subProjects.find((child) =>
      child.name.toLocaleLowerCase(i18n.language).includes(searched),
    )
    if (matching) setExpanded(matching.projectId)
  }, [searched, subProjects, i18n.language, editingChildren, draft])

  const visible = projects.filter((project) => {
    if (project.id === draft?.id) return true
    if (visibility !== 'all' && project.isVisible !== (visibility === 'visible')) return false

    const childNames = subProjects
      .filter((child) => child.projectId === project.id)
      .map((child) => child.name)
    const searchableText = [project.name, project.category ?? '', ...childNames]
      .join(' ')
      .toLocaleLowerCase(i18n.language)

    return searchableText.includes(searched)
  })

  async function toggleVisibility(project: Project, isVisible: boolean) {
    if (
      editor.busy ||
      editingChildren ||
      pendingVisibilityIds.current.has(project.id) ||
      activeProjectIds.includes(project.id)
    ) {
      return
    }

    pendingVisibilityIds.current.add(project.id)
    setPendingVisibility((current) => ({ ...current, [project.id]: isVisible }))

    try {
      await onVisibilityChange(project, isVisible)
    } finally {
      pendingVisibilityIds.current.delete(project.id)
      setPendingVisibility((current) => {
        const next = { ...current }
        delete next[project.id]
        return next
      })
    }
  }

  async function deleteProject() {
    if (!deleting) return
    if (await onDelete(deleting.id)) setDeleting(undefined)
  }

  const columns = useProjectColumns({
    projects,
    categories,
    busy,
    editingBusy: editor.editingBusy,
    orderError: editor.orderError,
    onOrderTouched: editor.touchOrder,
    onInvalidSave: explainInvalidSave,
    nameInput: editor.nameInput,
    newNameInput: editor.newNameInput,
    visibility: {
      pending: pendingVisibility,
      disabled: editor.busy || editingChildren,
      activeProjectIds,
      onChange: toggleVisibility,
    },
  })

  return (
    <>
      <DataTable<Project, ProjectEditorDraft>
        className="projects-table"
        mode="editable"
        title={t('projects')}
        description={t(projects.length ? 'projectOrderHelp' : 'newProjectHelp')}
        count={projects.length}
        rows={visible}
        columns={columns}
        getRowId={(project) => project.id}
        busy={editor.busy || editingChildren}
        refreshDisabled={refreshDisabled}
        getRowGroup={(project) => (project.status === 'Complete' ? 1 : 0)}
        rowClassName={(project) => (project.status === 'Complete' ? 'work-complete' : '')}
        expansion={{
          isExpanded: (project) => expanded === project.id,
          onToggle: (project) =>
            setExpanded((current) => (current === project.id ? undefined : project.id)),
          render: (project) => (
            <SubProjectsView
              project={project}
              rows={subProjects.filter((child) => child.projectId === project.id)}
              sessions={sessions}
              busy={busy}
              error={error}
              onEditingChange={setEditingChildren}
              onSave={onSaveSubProject}
              onVisibilityChange={onSubProjectVisibilityChange}
              onDelete={onDeleteSubProject}
            />
          ),
        }}
        isRowBusy={(project) =>
          project.id !== draft?.id && Object.hasOwn(pendingVisibility, project.id)
        }
        emptyMessage={t(projects.length ? 'noMatchingProjects' : 'emptyProjects')}
        sort={sort}
        onSortChange={setSort}
        onRefresh={() => {
          void onRefresh()
        }}
        search={{
          value: query,
          onChange: setQuery,
          label: t('searchProjects'),
          placeholder: t('searchProjectsPlaceholder'),
        }}
        toolbar={
          <>
            <button
              type="button"
              disabled={busy || editingChildren}
              onClick={() => setCategoriesOpen(true)}
            >
              <Tags size={16} />
              {t('categories')}
            </button>
            <CustomDropdown
              label={t('filterProjects')}
              value={visibility}
              onChange={setVisibility}
              disabled={busy || !!draft || !!editor.newDraft || editingChildren}
              className="project-filter"
              options={[
                { value: 'all', label: t('allProjects') },
                { value: 'visible', label: t('visibleProjects') },
                { value: 'hidden', label: t('hiddenProjects') },
              ]}
            />
          </>
        }
        editing={
          draft
            ? {
                rowId: draft.id ?? null,
                draft,
                onChange: setDraft,
                onSave: save,
                onInvalidSave: () => explainInvalidSave(),
                onCancel: editor.cancel,
                onFocusLost: draft.id ? editor.autoSave : undefined,
                hideSave: !!draft.id,
                canSave: editor.canSave,
              }
            : undefined
        }
        creating={
          editor.newDraft
            ? {
                rowId: null,
                draft: editor.newDraft,
                onChange: editor.setNewDraft,
                onSave: editor.saveNew,
                onInvalidSave: editor.explainInvalidCreate,
                onCancel: editor.toggleCreate,
                canSave: editor.canCreate,
              }
            : undefined
        }
        onToggleCreate={editor.toggleCreate}
        allowEditWhileCreating
        allowEditWhileEditing
        onEditRow={edit}
        rowAction={{
          isEnabled: () => true,
          onActivate: edit,
          label: (project) => t('editProject') + ': ' + project.name,
        }}
        onDeleteRow={(project) => {
          clearError()
          setDeleting(project)
        }}
        canDeleteRow={(project) => !activeProjectIds.includes(project.id)}
        actionLabels={{
          edit: t('editProject'),
          save: t('saveProject'),
          delete: t('deleteProject'),
          create: t('newProject'),
          deleteDisabled: t('errors.closeProjectFirst'),
        }}
      />

      <CategoriesDialog
        open={categoriesOpen}
        onClose={() => setCategoriesOpen(false)}
        onDeleted={(name) => {
          editor.updateCategory(name, '')
        }}
        onRenamed={(previousName, name) => {
          editor.updateCategory(previousName, name)
        }}
      />

      <ModalOverlay
        open={!!deleting}
        title={t('deleteProject')}
        busy={busy}
        onClose={() => setDeleting(undefined)}
      >
        <div className="stack">
          <p>{t('deleteProjectPrompt', { name: deleting?.name })}</p>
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
                void deleteProject()
              }}
            >
              <Trash2 size={16} />
              {t('deleteProject')}
            </button>
          </div>
        </div>
      </ModalOverlay>
    </>
  )
}
