import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast'
import type {
  ConnectionSettings,
  Project,
  ProjectDraft,
  SubProject,
  SubProjectDraft,
} from '../../../../../shared/contracts'
import { refreshWorkspace, workspaceKey } from '../../../core/queries/queryClient'
import { connectionIdentity, useStartup } from '../../Settings/hooks/useStartup'
import {
  invalidateProjectSnapshot,
  readProjectSnapshot,
  saveProjectSnapshot,
} from '../projectSnapshot'

export function projectQueryKey(settings?: ConnectionSettings) {
  return [...workspaceKey, 'projects', connectionIdentity(settings)] as const
}

export function useProjects() {
  const { data: startup } = useStartup()
  const snapshot = readProjectSnapshot(startup?.settings)
  const query = useQuery({
    queryKey: projectQueryKey(startup?.settings),
    queryFn: async ({ signal }) => {
      const projects = await window.timeTracker.invoke('projects', undefined)
      // A cancelled older read must not recreate a snapshot invalidated by a write.
      if (!signal.aborted) saveProjectSnapshot(startup!.settings, projects)
      return projects
    },
    placeholderData: snapshot,
    enabled: startup?.connected === true,
  })
  return {
    ...query,
    data: query.data ?? snapshot,
    isPlaceholderData: query.isPlaceholderData || (!query.data && snapshot !== undefined),
  }
}

export function useSubProjects() {
  const { data: startup } = useStartup()
  return useQuery({
    queryKey: [...workspaceKey, 'subProjects'],
    queryFn: () => window.timeTracker.invoke('subProjects', undefined),
    enabled: startup?.connected === true,
  })
}

export function useProjectActions() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { data: startup } = useStartup()
  const [autoSaveError, setAutoSaveError] = useState<unknown>(null)
  const visibilityWrites = useRef(new Map<string, Promise<void>>())
  const visibilityMutation = useMutation({
    mutationKey: ['projectVisibility'],
    mutationFn: (action: () => Promise<void>) => action(),
  })
  const mutation = useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    // Refresh errors belong to the read queries, not the confirmed write.
    onSuccess: () => {
      invalidateProjectSnapshot(startup?.settings)
      void refreshWorkspace()
    },
  })

  async function change(action: () => Promise<unknown>, message?: string) {
    try {
      await mutation.mutateAsync(action)
      if (message) toast.success(message)
      return true
    } catch {
      return false
    }
  }

  async function changeVisibility(id: string, isVisible: boolean, subProject = false) {
    const write = visibilityMutation.mutateAsync(async () => {
      await window.timeTracker.invoke(
        subProject ? 'setSubProjectVisibility' : 'setProjectVisibility',
        { id, isVisible },
      )
      const key = subProject ? [...workspaceKey, 'subProjects'] : projectQueryKey(startup?.settings)
      // Discard reads started before this confirmed write; leave other workspace data alone.
      await client.cancelQueries({ queryKey: key, exact: true })
      const refreshPending = client.getQueryState(key)?.isInvalidated
      if (subProject) {
        client.setQueryData<SubProject[]>(key, (rows) =>
          rows?.map((row) => (row.id === id ? { ...row, isVisible } : row)),
        )
      } else {
        const projects = client.setQueryData<Project[]>(key, (rows) =>
          rows?.map((row) => (row.id === id ? { ...row, isVisible } : row)),
        )
        if (projects && startup) saveProjectSnapshot(startup.settings, projects)
      }
      // Keep a refresh requested by another confirmed create/edit/delete.
      if (refreshPending) void client.invalidateQueries({ queryKey: key, exact: true })
    })
    visibilityWrites.current.set(id, write)
    try {
      await write
      return true
    } catch {
      return false
    } finally {
      if (visibilityWrites.current.get(id) === write) visibilityWrites.current.delete(id)
    }
  }

  return {
    error: autoSaveError ?? visibilityMutation.error ?? mutation.error,
    clearError: () => {
      setAutoSaveError(null)
      visibilityMutation.reset()
      mutation.reset()
    },
    autoSave: async (draft: ProjectDraft, id: string) => {
      try {
        setAutoSaveError(null)
        // A row can be edited while its independent visibility request finishes.
        await visibilityWrites.current.get(id)
        const stored = client
          .getQueryData<Project[]>(projectQueryKey(startup?.settings))
          ?.find((project) => project.id === id)
        await window.timeTracker.invoke('updateProject', {
          ...draft,
          id,
          isVisible: stored?.isVisible ?? draft.isVisible,
        })
        invalidateProjectSnapshot(startup?.settings)
        await refreshWorkspace().catch(() => {
          /* Read queries own refresh failures after a saved write. */
        })
        return true
      } catch (error) {
        setAutoSaveError(error)
        return false
      }
    },
    save: (draft: ProjectDraft, id?: string) =>
      change(
        () =>
          id
            ? window.timeTracker.invoke('updateProject', { ...draft, id })
            : window.timeTracker.invoke('createProject', draft),
        t(id ? 'projectSaved' : 'projectAdded'),
      ),
    setVisibility: (project: Project, isVisible: boolean) =>
      changeVisibility(project.id, isVisible),
    remove: (id: string) =>
      change(() => window.timeTracker.invoke('deleteProject', { id }), t('projectDeleted')),
    saveSubProject: (draft: SubProjectDraft, id?: string) =>
      change(
        () =>
          id
            ? window.timeTracker.invoke('updateSubProject', { ...draft, id })
            : window.timeTracker.invoke('createSubProject', draft),
        t('subProjectSaved'),
      ),
    setSubProjectVisibility: (id: string, isVisible: boolean) =>
      changeVisibility(id, isVisible, true),
    removeSubProject: (id: string) =>
      change(() => window.timeTracker.invoke('deleteSubProject', { id }), t('subProjectDeleted')),
  }
}
