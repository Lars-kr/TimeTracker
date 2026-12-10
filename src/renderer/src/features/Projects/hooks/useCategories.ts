import { useMutation, useQuery } from '@tanstack/react-query'
import type { Operations, Project } from '../../../../../shared/contracts'
import { queryClient, refreshWorkspace, workspaceKey } from '../../../core/queries/queryClient'
import { useStartup } from '../../Settings/hooks/useStartup'
import { projectQueryKey } from './useProjects'
import { invalidateProjectSnapshot } from '../projectSnapshot'

const categoriesKey = [...workspaceKey, 'categories'] as const

export function useCategories() {
  const { data: startup } = useStartup()
  return useQuery({
    queryKey: categoriesKey,
    queryFn: () => window.timeTracker.invoke('categories', undefined),
    enabled: startup?.connected === true,
  })
}

export function useCreateCategory() {
  return useMutation({
    mutationFn: (name: string) => window.timeTracker.invoke('createCategory', { name }),
    onSuccess: (category) => {
      // Make the confirmed entry selectable even if the background refresh fails.
      queryClient.setQueryData<string[]>(categoriesKey, (current) =>
        current ? [...current.filter((name) => name !== category.name), category.name] : undefined,
      )
      void queryClient.invalidateQueries({ queryKey: categoriesKey })
    },
  })
}

export function useRenameCategory() {
  const { data: startup } = useStartup()
  return useMutation({
    mutationFn: (input: Operations['renameCategory']['input']) =>
      window.timeTracker.invoke('renameCategory', input),
    onSuccess: ({ previousName, name }) => {
      queryClient.setQueryData<string[]>(categoriesKey, (current) =>
        current?.map((category) => (category === previousName ? name : category)),
      )
      invalidateProjectSnapshot(startup?.settings)
      queryClient.setQueryData<Project[]>(projectQueryKey(startup?.settings), (current) =>
        current?.map((project) =>
          project.category === previousName ? { ...project, category: name } : project,
        ),
      )
      // Sessions and reports also display category names from their projects.
      void refreshWorkspace()
    },
  })
}

export function useDeleteCategory() {
  return useMutation({
    mutationFn: (name: string) => window.timeTracker.invoke('deleteCategory', { name }),
    onSuccess: ({ name }) => {
      queryClient.setQueryData<string[]>(categoriesKey, (current) =>
        current?.filter((category) => category !== name),
      )
      void queryClient.invalidateQueries({ queryKey: categoriesKey })
    },
  })
}
