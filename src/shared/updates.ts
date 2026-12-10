export type UpdateStatus =
  'idle' | 'checking' | 'downloading' | 'ready' | 'installing' | 'current' | 'error' | 'disabled'

export interface UpdateState {
  version: string
  status: UpdateStatus
  availableVersion?: string
  percent?: number
  disabledReason?: 'development' | 'platform' | 'configuration'
  errorMessage?: string
  logPath: string
}

export interface UpdatesApi {
  state(): Promise<UpdateState>
  check(): Promise<UpdateState>
  install(): Promise<void>
  subscribe(listener: (state: UpdateState) => void): () => void
}
