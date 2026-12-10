import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import type { Project, ProjectDraft } from '../../../../../shared/contracts'
import type { ProjectEditorDraft } from '../types/projectEditor'

interface Options {
  projects: Project[]
  busy: boolean
  onSave: (draft: ProjectDraft, id?: string) => Promise<boolean>
  onAutoSave: (draft: ProjectDraft, id: string) => Promise<boolean>
  clearError: () => void
}

function newProjectDraft(): ProjectEditorDraft {
  return { name: '', category: '', isVisible: true, status: 'Open' }
}

function newDraftChanged(draft?: ProjectEditorDraft) {
  return (
    !!draft &&
    (draft.name !== '' || draft.category !== '' || !draft.isVisible || draft.status !== 'Open')
  )
}

export function useProjectEditor({ projects, busy, onSave, onAutoSave, clearError }: Options) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<ProjectEditorDraft>()
  const [newDraft, setNewDraft] = useState<ProjectEditorDraft | undefined>(() =>
    projects.length ? undefined : newProjectDraft(),
  )
  const [orderTouched, setOrderTouched] = useState(false)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const pendingSave = useRef<Promise<boolean> | null>(null)
  const pendingCreate = useRef<Promise<boolean> | null>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const newNameInput = useRef<HTMLInputElement>(null)
  const focusName = useRef<'edit' | 'create' | undefined>(projects.length ? undefined : 'create')
  const restoreFocus = useRef<HTMLElement | null>(null)
  const previousProjectCount = useRef(projects.length)

  useEffect(() => {
    if (previousProjectCount.current > 0 && projects.length === 0) {
      focusName.current = 'create'
      setNewDraft((current) => current ?? newProjectDraft())
    }
    previousProjectCount.current = projects.length
  }, [projects.length])

  const editingBusy = busy || saving || creating
  useEffect(() => {
    if (editingBusy) return
    const input =
      focusName.current === 'edit'
        ? nameInput.current
        : focusName.current === 'create'
          ? newNameInput.current
          : null
    if (input) {
      focusName.current = undefined
      input.focus()
    } else if (restoreFocus.current?.isConnected && document.activeElement === document.body) {
      restoreFocus.current.focus()
    }
    restoreFocus.current = null
  }, [editingBusy, draft, newDraft])

  const original = projects.find((project) => project.id === draft?.id)
  useEffect(() => {
    if (!original || orderTouched) return
    const position = projects.indexOf(original) + 1
    setDraft((current) =>
      current?.id === original.id && current.sortOrder !== position
        ? { ...current, sortOrder: position }
        : current,
    )
  }, [original, projects, orderTouched])
  const rowChanged =
    !!draft &&
    (!original ||
      draft.name !== original.name ||
      draft.category !== (original.category ?? '') ||
      draft.status !== original.status ||
      (orderTouched && draft.sortOrder !== projects.indexOf(original) + 1))
  const hasNewChanges = newDraftChanged(newDraft)
  const validOrder =
    !draft ||
    (Number.isInteger(draft.sortOrder) &&
      draft.sortOrder! >= 1 &&
      draft.sortOrder! <= projects.length)
  const orderError =
    orderTouched && !validOrder ? t('sortOrderRange', { max: projects.length }) : undefined

  function explainInvalidSave(current = draft) {
    if (!current?.name.trim())
      toast.error(t('projectNameRequired'), { id: 'project-name-required' })
    else if (current.id && !validOrder) setOrderTouched(true)
  }

  function persist(): Promise<boolean> {
    if (pendingSave.current) return pendingSave.current
    if (!draft) return Promise.resolve(true)
    if (!rowChanged) {
      setDraft(undefined)
      setOrderTouched(false)
      return Promise.resolve(true)
    }
    if (editingBusy) return Promise.resolve(false)
    if (!draft.name.trim() || !validOrder) {
      explainInvalidSave()
      return Promise.resolve(false)
    }
    const current = draft
    setSaving(true)
    const payload: ProjectDraft = {
      name: current.name,
      category: current.category || null,
      isVisible: original?.isVisible ?? current.isVisible,
      sortOrder: orderTouched ? current.sortOrder : undefined,
      status: current.status,
    }
    const operation = (async () => {
      const saved = await onAutoSave(payload, current.id!)
      if (saved) {
        setDraft(undefined)
        setOrderTouched(false)
      }
      return saved
    })().finally(() => {
      pendingSave.current = null
      setSaving(false)
    })
    pendingSave.current = operation
    return operation
  }

  function saveNew(): Promise<boolean> {
    if (pendingCreate.current) return pendingCreate.current
    if (editingBusy || !newDraft) return Promise.resolve(false)
    if (!newDraft.name.trim()) {
      explainInvalidSave(newDraft)
      return Promise.resolve(false)
    }
    const current = newDraft
    const operation = (async () => {
      // Commit any existing-row edit before creating, without replacing the new draft.
      if (!(await persist())) return false
      setCreating(true)
      const saved = await onSave({ ...current, category: current.category || null })
      if (saved) {
        focusName.current = 'create'
        setNewDraft(newProjectDraft())
      }
      return saved
    })().finally(() => {
      pendingCreate.current = null
      setCreating(false)
    })
    pendingCreate.current = operation
    return operation
  }

  async function edit(project: Project) {
    if (editingBusy) return
    if (draft?.id && draft.id !== project.id && !(await persist())) return
    clearError()
    focusName.current = 'edit'
    setOrderTouched(false)
    setDraft({
      ...project,
      category: project.category ?? '',
      sortOrder: projects.findIndex((row) => row.id === project.id) + 1,
    })
  }

  function cancel() {
    if (pendingSave.current) return
    if (newDraft) focusName.current = 'create'
    setDraft(undefined)
    setOrderTouched(false)
    clearError()
  }

  function toggleCreate() {
    if (editingBusy || pendingCreate.current) return
    clearError()
    if (!newDraft) focusName.current = 'create'
    else if (newNameInput.current?.closest('tr')?.contains(document.activeElement) && draft)
      focusName.current = 'edit'
    setNewDraft((current) => (current ? undefined : newProjectDraft()))
  }

  function updateCategory(previousName: string, category: string) {
    const update = (current?: ProjectEditorDraft) =>
      current?.category === previousName ? { ...current, category } : current
    setNewDraft(update)
    setDraft(update)
  }

  return {
    draft,
    setDraft,
    newDraft,
    setNewDraft,
    nameInput,
    newNameInput,
    dirty: rowChanged || hasNewChanges,
    saveBeforeLeave: draft && !hasNewChanges ? persist : undefined,
    busy: editingBusy,
    editingBusy,
    canSave: !editingBusy && !!draft?.name.trim() && validOrder,
    canCreate: !editingBusy && !!newDraft?.name.trim(),
    orderError,
    touchOrder: () => setOrderTouched(true),
    explainInvalidSave,
    explainInvalidCreate: () => explainInvalidSave(newDraft),
    save: async () => {
      await persist()
    },
    saveNew: async () => {
      await saveNew()
    },
    autoSave: async (nextTarget: HTMLElement | null) => {
      restoreFocus.current = nextTarget
      await persist()
    },
    edit,
    cancel,
    toggleCreate,
    updateCategory,
  }
}
