import type { ReactNode } from 'react'

export interface DataTableSort {
  key: string
  direction: 'asc' | 'desc'
}

export interface DataTableColumn<T, Draft = T> {
  key: string
  header: string
  width?: string
  align?: 'left' | 'center' | 'right'
  className?: string
  render: (row: T) => ReactNode
  sortValue?: (row: T) => string | number
  renderEditor?: (draft: Draft, onChange: (draft: Draft) => void) => ReactNode
  footer?: ReactNode
}

export interface DataTableEditing<Draft> {
  /** null identifies the new row; saved rows use getRowId. */
  rowId: string | null
  draft: Draft
  onChange: (draft: Draft) => void
  onSave: () => void | Promise<void>
  onCancel: () => void
  onFocusLost?: (nextTarget: HTMLElement | null) => void
  hideSave?: boolean
  canSave: boolean
  /** Explain validation when Save is attempted; persistence remains blocked. */
  onInvalidSave?: () => void
}

interface BaseProps<T, Draft> {
  className?: string
  title: string
  headingActions?: ReactNode
  description?: ReactNode
  count?: number
  rows: readonly T[]
  columns: readonly DataTableColumn<T, Draft>[]
  getRowId: (row: T) => string
  emptyMessage: string
  loading?: boolean
  error?: string
  busy?: boolean
  isRowBusy?: (row: T) => boolean
  toolbar?: ReactNode
  notice?: ReactNode
  /** Alternate view using the same heading, filters, notices and footer. */
  body?: ReactNode
  footer?: ReactNode
  search?: { value: string; onChange: (value: string) => void; label: string; placeholder: string }
  onRefresh?: () => void
  /** A failed read may block editing while still allowing a retry. */
  refreshDisabled?: boolean
  sort?: DataTableSort
  defaultSort?: DataTableSort
  onSortChange?: (sort: DataTableSort) => void
  getRowGroup?: (row: T) => number
  rowClassName?: (row: T) => string
  rowAction?: {
    isEnabled: (row: T) => boolean
    onActivate: (row: T) => void
    label: (row: T) => string
  }
  expansion?: {
    isExpanded: (row: T) => boolean
    onToggle: (row: T) => void
    render: (row: T) => ReactNode
  }
}

export type DataTableProps<T, Draft = T> = BaseProps<T, Draft> &
  (
    | {
        mode: 'readOnly'
        editing?: never
        creating?: never
        onEditRow?: never
        onDeleteRow?: never
        canDeleteRow?: never
        onToggleCreate?: never
        actionLabels?: never
      }
    | {
        mode: 'editable'
        /** Omit for features that open a separate edit dialog. */
        editing?: DataTableEditing<Draft>
        /** An independent new row rendered above the saved rows. */
        creating?: DataTableEditing<Draft>
        onEditRow?: (row: T) => void
        onDeleteRow?: (row: T) => void
        canDeleteRow?: (row: T) => boolean
        onToggleCreate?: () => void
        allowEditWhileCreating?: boolean
        allowEditWhileEditing?: boolean
        actionLabels?: {
          edit?: string
          save?: string
          delete?: string
          create?: string
          deleteDisabled?: string
        }
      }
  )
