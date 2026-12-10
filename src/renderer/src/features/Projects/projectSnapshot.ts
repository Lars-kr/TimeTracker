import type { ConnectionSettings, Project } from '../../../../shared/contracts'
import { connectionIdentity } from '../Settings/hooks/useStartup'

function snapshotKey(settings: ConnectionSettings) {
  return 'timetracker:project-preview:' + JSON.stringify(connectionIdentity(settings))
}

function isProject(value: unknown): value is Project {
  if (!value || typeof value !== 'object') return false
  const project = value as Partial<Project>
  return (
    typeof project.id === 'string' &&
    typeof project.name === 'string' &&
    (project.category === null || typeof project.category === 'string') &&
    typeof project.isVisible === 'boolean' &&
    Number.isSafeInteger(project.sortOrder) &&
    (project.status === 'Open' || project.status === 'Complete')
  )
}

/** Presentation only. TanStack marks this as placeholder data until a live read succeeds. */
export function readProjectSnapshot(settings?: ConnectionSettings): Project[] | undefined {
  if (!settings) return undefined
  try {
    const cached: unknown = JSON.parse(localStorage.getItem(snapshotKey(settings)) ?? 'null')
    return Array.isArray(cached) && cached.every(isProject) ? cached : undefined
  } catch {
    return undefined
  }
}

export function saveProjectSnapshot(settings: ConnectionSettings, projects: Project[]) {
  try {
    localStorage.setItem(snapshotKey(settings), JSON.stringify(projects))
  } catch {
    // A full or unavailable local cache must never fail the live project read.
  }
}

export function invalidateProjectSnapshot(settings?: ConnectionSettings) {
  if (!settings) return
  try {
    localStorage.removeItem(snapshotKey(settings))
  } catch {
    // Local storage can be unavailable; the live query is still invalidated separately.
  }
}
