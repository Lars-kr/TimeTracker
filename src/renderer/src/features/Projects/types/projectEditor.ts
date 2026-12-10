import type { ProjectDraft } from '../../../../../shared/contracts'

export type ProjectEditorDraft = Omit<ProjectDraft, 'category'> & {
  id?: string
  category: string
}
