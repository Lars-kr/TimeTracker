import type { UpdatesApi } from './updates'

export type SessionStatus = 'Active' | 'Completed' | 'NeedsReview' | 'Adjusted'
export interface ConnectionSettings {
  server: string
  database: string
  windowsAuthentication: boolean
  username: string
  password: string
  trustServerCertificate: boolean
  hasPassword?: boolean
}
export interface Startup {
  configured: boolean
  connected: boolean
  settings: ConnectionSettings
}
export type WorkStatus = 'Open' | 'Complete'
export interface Project {
  id: string
  name: string
  category: string | null
  isVisible: boolean
  sortOrder: number
  status: WorkStatus
}
export interface ProjectDraft {
  name: string
  category: string | null
  isVisible: boolean
  sortOrder?: number
  status: WorkStatus
}
export interface SubProject {
  id: string
  projectId: string
  name: string
  isVisible: boolean
  sortOrder: number
  status: WorkStatus
}
export interface SubProjectDraft {
  projectId: string
  name: string
  isVisible: boolean
  sortOrder?: number
  status: WorkStatus
}
export interface TimeSession {
  id: string
  projectId: string
  projectName: string
  category: string | null
  subProjectId: string | null
  subProjectName: string | null
  startedAt: string
  endedAt: string | null
  status: SessionStatus
}
export interface SessionSearch {
  sessions: TimeSession[]
  hasMore: boolean
}
export interface ReportRow {
  projectId: string
  projectName: string
  category: string | null
  minutes: number
}
export interface SubProjectReportRow extends ReportRow {
  subProjectId: string | null
  subProjectName: string | null
}
export interface ReportBucket {
  from: string
  to: string
}
export interface ReportPoint {
  projectId: string
  bucketIndex: number
  minutes: number
}
export interface SubProjectReportPoint extends ReportPoint {
  subProjectId: string | null
}
export interface ReportRequest {
  from: string
  to: string
  buckets: ReportBucket[]
}
export interface Report {
  rows: ReportRow[]
  subProjectRows: SubProjectReportRow[]
  unresolvedSessions: number
  buckets: ReportBucket[]
  points: ReportPoint[]
  subProjectPoints: SubProjectReportPoint[]
}
export interface ConnectionTestResult {
  status: 'connected' | 'databaseMissing'
}
export interface BarSize {
  width: number
  height: number
  above?: number
  revision?: number
}
export interface BarPlacement {
  popupAbove: boolean
  popupMaxHeight: number
  revision: number
  width: number
  height: number
}
export interface Operations {
  startup: { input: undefined; output: Startup }
  connectDatabase: { input: undefined; output: { connected: boolean } }
  testConnection: { input: ConnectionSettings; output: ConnectionTestResult }
  listDatabases: { input: ConnectionSettings; output: string[] }
  createDatabase: { input: ConnectionSettings; output: ConnectionTestResult }
  saveConnection: { input: ConnectionSettings; output: { success: boolean } }
  projects: { input: undefined; output: Project[] }
  categories: { input: undefined; output: string[] }
  createCategory: { input: { name: string }; output: { name: string } }
  deleteCategory: { input: { name: string }; output: { name: string } }
  renameCategory: {
    input: { previousName: string; name: string }
    output: { previousName: string; name: string }
  }
  createProject: { input: ProjectDraft; output: Project }
  updateProject: { input: ProjectDraft & { id: string }; output: { success: boolean } }
  setProjectVisibility: { input: { id: string; isVisible: boolean }; output: { success: boolean } }
  deleteProject: { input: { id: string }; output: { success: boolean } }
  subProjects: { input: undefined; output: SubProject[] }
  createSubProject: { input: SubProjectDraft; output: { success: boolean } }
  updateSubProject: { input: SubProjectDraft & { id: string }; output: { success: boolean } }
  setSubProjectVisibility: {
    input: { id: string; isVisible: boolean }
    output: { success: boolean }
  }
  deleteSubProject: { input: { id: string }; output: { success: boolean } }
  sessions: { input: undefined; output: TimeSession[] }
  searchSessions: { input: { from: string; to: string }; output: SessionSearch }
  deleteSession: { input: { id: string }; output: { success: boolean } }
  toggleProject: {
    input: { projectId: string; subProjectId: string | null; startedAt?: string }
    output: { success: boolean }
  }
  correctSession: {
    input: { id: string; startedAt: string; endedAt: string | null; reason: string }
    output: { success: boolean }
  }
  report: { input: ReportRequest; output: Report }
}
export interface DesktopApi {
  updates: UpdatesApi
  setLanguage(language: 'nb' | 'en'): Promise<void>
  invoke<K extends keyof Operations>(
    operation: K,
    input: Operations[K]['input'],
  ): Promise<Operations[K]['output']>
  setView(view: 'bar' | 'management' | 'details', barSize?: BarSize): Promise<BarPlacement>
  quit(): Promise<void>
}
