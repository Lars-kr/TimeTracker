import { useTranslation } from 'react-i18next'
import type { RefObject } from 'react'
import { Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import type { Project, WorkStatus } from '../../../../../shared/contracts'
import type { DataTableColumn } from '../../../shared/components/DataTable'
import { CustomDropdown } from '../../../shared/components/CustomDropdown'
import { TextInput } from '../../../shared/components/TextInput'
import { ToggleSwitch } from '../../../shared/components/ToggleSwitch'
import type { ProjectEditorDraft } from '../types/projectEditor'

interface Options {
  projects: Project[]
  categories?: string[]
  busy: boolean
  editingBusy: boolean
  orderError?: string
  onOrderTouched: () => void
  onInvalidSave: (draft: ProjectEditorDraft) => void
  nameInput: RefObject<HTMLInputElement | null>
  newNameInput: RefObject<HTMLInputElement | null>
  visibility: {
    pending: Record<string, boolean>
    disabled: boolean
    activeProjectIds: string[]
    onChange: (project: Project, isVisible: boolean) => Promise<void>
  }
}

export function useProjectColumns({
  projects,
  categories,
  busy,
  editingBusy,
  orderError,
  onOrderTouched,
  onInvalidSave,
  nameInput,
  newNameInput,
  visibility,
}: Options): DataTableColumn<Project, ProjectEditorDraft>[] {
  const { t } = useTranslation()
  const positions = new Map(projects.map((project, index) => [project.id, index + 1]))

  function renderVisibility(project: Project) {
    return (
      <ToggleSwitch
        checked={visibility.pending[project.id] ?? project.isVisible}
        label={t('projectVisibility', { name: project.name })}
        pending={Object.hasOwn(visibility.pending, project.id)}
        preserveFocus
        disabled={visibility.disabled || visibility.activeProjectIds.includes(project.id)}
        onChange={(isVisible) => {
          void visibility.onChange(project, isVisible)
        }}
      />
    )
  }

  return [
    {
      key: 'sortOrder',
      header: t('sortOrder'),
      width: '140px',
      className: 'project-order-cell mono',
      render: (project) => positions.get(project.id),
      sortValue: (project) => positions.get(project.id)!,
      renderEditor: (row, change) =>
        row.id ? (
          <TextInput
            label={t('sortOrder')}
            type="number"
            min={1}
            max={projects.length}
            step={1}
            required
            disabled={editingBusy}
            error={orderError}
            onBlur={onOrderTouched}
            onInvalid={(event) => {
              event.preventDefault()
              onOrderTouched()
            }}
            value={row.sortOrder ?? ''}
            onChange={(value) => {
              onOrderTouched()
              change({ ...row, sortOrder: value ? Number(value) : undefined })
            }}
          />
        ) : (
          <Plus size={16} />
        ),
    },
    {
      key: 'name',
      header: t('name'),
      className: 'project-name',
      render: (project) => project.name,
      sortValue: (project) => project.name,
      renderEditor: (row, change) => (
        <TextInput
          inputRef={row.id ? nameInput : newNameInput}
          label={t('name')}
          placeholder={t('newProjectName')}
          value={row.name}
          required
          maxLength={160}
          disabled={editingBusy}
          onInvalid={(event) => {
            event.preventDefault()
            onInvalidSave(row)
          }}
          onChange={(name) => {
            change({ ...row, name })
            if (name.trim()) toast.dismiss('project-name-required')
          }}
        />
      ),
    },
    {
      key: 'category',
      header: t('projectCategory'),
      width: '24%',
      className: 'project-category muted',
      render: (project) => project.category || '—',
      sortValue: (project) => project.category ?? '',
      renderEditor: (row, change) => (
        <CustomDropdown
          label={t('projectCategory')}
          value={row.category}
          disabled={editingBusy || !categories}
          options={[
            { value: '', label: t('noCategory') },
            ...(categories ?? (row.category ? [row.category] : [])).map((category) => ({
              value: category,
              label: category,
            })),
          ]}
          onChange={(category) => change({ ...row, category })}
        />
      ),
    },
    {
      key: 'visibility',
      header: t('visibleOnBar'),
      width: '106px',
      align: 'center',
      render: renderVisibility,
      renderEditor: (row, change) => {
        const project = projects.find((project) => project.id === row.id)
        if (project) return renderVisibility(project)

        return (
          <ToggleSwitch
            checked={row.isVisible}
            label={t('projectVisibility', { name: row.name || t('newProject') })}
            disabled={busy}
            onChange={(isVisible) => change({ ...row, isVisible })}
          />
        )
      },
    },
    {
      key: 'status',
      header: t('workStatus'),
      width: '160px',
      className: 'project-status',
      render: (project) => (
        <span className={'work-status ' + project.status}>{t('work.' + project.status)}</span>
      ),
      renderEditor: (row, change) => (
        <CustomDropdown
          label={t('workStatus')}
          value={row.status}
          disabled={editingBusy}
          onChange={(status) => change({ ...row, status: status as WorkStatus })}
          options={[
            { value: 'Open', label: t('work.Open') },
            { value: 'Complete', label: t('work.Complete') },
          ]}
        />
      ),
    },
  ]
}
