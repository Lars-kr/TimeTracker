import { useIsFetching, useIsMutating } from '@tanstack/react-query'
import { refreshWorkspace, workspaceKey } from '../../../core/queries/queryClient'
import { RequestError } from '../../../shared/components/RequestError'
import { errorCode } from '../../../shared/errorCode'
import { useSessions } from '../../Tracking/hooks/useSessions'
import { ProjectsTable } from '../components/ProjectsTable'
import { useCategories } from '../hooks/useCategories'
import { useProjectActions, useProjects, useSubProjects } from '../hooks/useProjects'

export function ProjectsPage() {
  const projects = useProjects()
  const categories = useCategories()
  const subProjects = useSubProjects()
  const sessions = useSessions()
  const actions = useProjectActions()
  // Visibility writes have their own row-level pending state. Keep navigation guards global.
  const mutating =
    useIsMutating({
      predicate: (mutation) => mutation.options.mutationKey?.[0] !== 'projectVisibility',
    }) > 0
  const fetching = useIsFetching({ queryKey: workspaceKey }) > 0
  const error =
    actions.error ?? projects.error ?? categories.error ?? subProjects.error ?? sessions.error
  const ready = [projects, categories, subProjects, sessions].every(
    (query) => query.data !== undefined && !query.isError && !query.isPlaceholderData,
  )
  return (
    <>
      <RequestError error={error} />
      <ProjectsTable
        projects={projects.data ?? []}
        categories={categories.data}
        subProjects={subProjects.data ?? []}
        sessions={sessions.data ?? []}
        busy={mutating || fetching || !ready}
        refreshDisabled={!ready ? mutating || fetching : undefined}
        error={error ? errorCode(error) : undefined}
        activeProjectIds={(sessions.data ?? [])
          .filter((session) => !session.endedAt)
          .map((session) => session.projectId)}
        clearError={actions.clearError}
        onRefresh={refreshWorkspace}
        onSave={actions.save}
        onAutoSave={actions.autoSave}
        onVisibilityChange={actions.setVisibility}
        onDelete={actions.remove}
        onSaveSubProject={actions.saveSubProject}
        onSubProjectVisibilityChange={actions.setSubProjectVisibility}
        onDeleteSubProject={actions.removeSubProject}
      />
    </>
  )
}
