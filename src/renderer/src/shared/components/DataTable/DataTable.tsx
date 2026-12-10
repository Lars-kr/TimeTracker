import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { TextInput } from '../TextInput'
import type { DataTableEditing, DataTableProps, DataTableSort } from './types'
import './data-table.css'

/** Columns describe presentation; features own drafts, validation and persistence. */
export function DataTable<T, Draft = T>(props: DataTableProps<T, Draft>) {
  const { t, i18n } = useTranslation()
  const { title, columns, rows, busy = false, loading = false, editing } = props
  const [localSort, setLocalSort] = useState<DataTableSort | undefined>(props.defaultSort)
  const sort = props.sort ?? localSort
  const creating = props.creating ?? (editing?.rowId === null ? editing : undefined)
  const controlsDisabled = busy || !!editing || !!creating
  const hasActions =
    props.mode === 'editable' && !!(props.onEditRow || props.onDeleteRow || editing || creating)
  const hasControls = hasActions || !!props.expansion
  const adding = !!creating
  const columnCount = columns.length + Number(hasControls)
  const labels = props.actionLabels
  const ordered = [...rows]
  const sortedColumn = columns.find((column) => column.key === sort?.key)
  if (sortedColumn?.sortValue && sort) {
    const value = sortedColumn.sortValue
    const collator = new Intl.Collator(i18n.language, { numeric: true, sensitivity: 'base' })
    ordered.sort((a, b) => {
      const left = value(a),
        right = value(b)
      const result =
        typeof left === 'number' && typeof right === 'number'
          ? left - right
          : collator.compare(String(left), String(right))
      return sort.direction === 'desc' ? -result : result
    })
  }
  if (props.getRowGroup) ordered.sort((a, b) => props.getRowGroup!(a) - props.getRowGroup!(b))
  const canEdit = (row: T, includeRowBusy = true) =>
    !busy &&
    (!includeRowBusy || !props.isRowBusy?.(row)) &&
    (!creating || (props.mode === 'editable' && props.allowEditWhileCreating)) &&
    (!editing ||
      (props.mode === 'editable' &&
        (editing.rowId === null ? props.allowEditWhileCreating : props.allowEditWhileEditing)))
  const canActivate = (row: T) => !!props.rowAction?.isEnabled(row) && canEdit(row)
  function toggleSort(key: string) {
    const next: DataTableSort = {
      key,
      direction: sort?.key === key && sort.direction === 'asc' ? 'desc' : 'asc',
    }
    setLocalSort(next)
    props.onSortChange?.(next)
  }
  function saveEditor(current: DataTableEditing<Draft>, rowBusy: boolean) {
    if (rowBusy) return
    if (current.canSave) void current.onSave()
    else current.onInvalidSave?.()
  }
  function editor(current: DataTableEditing<Draft>, baseRow?: T) {
    const rowBusy = busy || (!!baseRow && !!props.isRowBusy?.(baseRow))
    return (
      <tr
        className="data-table-editor"
        aria-busy={rowBusy || undefined}
        key={baseRow ? `edit:${props.getRowId(baseRow)}` : 'create'}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            current.onFocusLost?.(
              event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null,
            )
        }}
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            !event.defaultPrevented &&
            !event.nativeEvent.isComposing &&
            (event.target as HTMLElement).tagName === 'INPUT'
          ) {
            event.preventDefault()
            saveEditor(current, rowBusy)
          }
        }}
      >
        {columns.map((column) => (
          <td key={column.key} className={column.className} style={{ textAlign: column.align }}>
            {column.renderEditor
              ? column.renderEditor(current.draft, current.onChange)
              : baseRow
                ? column.render(baseRow)
                : null}
          </td>
        ))}
        <td className="data-table-actions">
          <div className="row-actions">
            {!current.hideSave && (
              <button
                type="button"
                className="icon-button data-table-save"
                disabled={rowBusy || (!current.canSave && !current.onInvalidSave)}
                aria-disabled={rowBusy || !current.canSave || undefined}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => saveEditor(current, rowBusy)}
                aria-label={labels?.save ?? t('saveRow')}
                title={labels?.save ?? t('saveRow')}
              >
                <Save size={18} />
              </button>
            )}
            <button
              type="button"
              className="icon-button"
              disabled={rowBusy}
              onPointerDown={(event) => event.preventDefault()}
              onClick={current.onCancel}
              aria-label={t('cancel')}
              title={t('cancel')}
            >
              <X size={18} />
            </button>
            {props.expansion && <span className="data-table-expand-placeholder" />}
          </div>
        </td>
      </tr>
    )
  }
  const stateMessage =
    props.error ??
    (loading ? t('loading') : !rows.length && !adding ? props.emptyMessage : undefined)
  const viewport = (
    <div
      className="data-table-scroll"
      role="region"
      aria-label={title}
      tabIndex={0}
      aria-busy={loading}
    >
      <table>
        <colgroup>
          {columns.map((column) => (
            <col key={column.key} style={{ width: column.width }} />
          ))}
          {hasControls && (
            <col style={{ width: hasActions ? (props.expansion ? '134px' : '98px') : '52px' }} />
          )}
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={{ textAlign: column.align }}
                aria-sort={
                  column.sortValue
                    ? sort?.key === column.key
                      ? sort.direction === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                    : undefined
                }
              >
                {column.sortValue ? (
                  <button
                    type="button"
                    className="data-table-sort"
                    disabled={controlsDisabled}
                    onClick={() => toggleSort(column.key)}
                  >
                    <span>{column.header}</span>
                    {sort?.key === column.key ? (
                      sort.direction === 'asc' ? (
                        <ChevronUp size={20} strokeWidth={2.5} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={20} strokeWidth={2.5} aria-hidden="true" />
                      )
                    ) : (
                      <ChevronsUpDown size={18} aria-hidden="true" />
                    )}
                  </button>
                ) : (
                  column.header
                )}
              </th>
            ))}
            {hasControls && (
              <th scope="col">
                <span className="sr-only">{t(hasActions ? 'actions' : 'expandProject')}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {creating && editor(creating)}
          {stateMessage ? (
            <tr>
              <td colSpan={columnCount} className="empty-state">
                <span
                  role={props.error ? 'alert' : 'status'}
                  className={props.error ? 'field-error' : undefined}
                >
                  {stateMessage}
                </span>
              </td>
            </tr>
          ) : (
            ordered.map((row) =>
              editing?.rowId === props.getRowId(row) ? (
                editor(editing!, row)
              ) : (
                <Fragment key={`view:${props.getRowId(row)}`}>
                  <tr
                    className={
                      (props.rowClassName?.(row) ?? '') +
                      (canActivate(row) ? ' data-table-actionable' : '')
                    }
                    aria-busy={props.isRowBusy?.(row) || undefined}
                    tabIndex={canActivate(row) ? 0 : undefined}
                    aria-label={canActivate(row) ? props.rowAction?.label(row) : undefined}
                    onPointerDown={(event) => {
                      if (
                        editing &&
                        canActivate(row) &&
                        !(event.target as Element).closest('button, input, select, a, label')
                      )
                        event.preventDefault()
                    }}
                    onKeyDown={(event) => {
                      if (
                        canActivate(row) &&
                        event.target === event.currentTarget &&
                        (event.key === 'Enter' || event.key === ' ')
                      ) {
                        event.preventDefault()
                        props.rowAction!.onActivate(row)
                      }
                    }}
                    onClick={(event) => {
                      if ((event.target as HTMLElement).closest('button, input, select, a, label'))
                        return
                      if (canActivate(row)) props.rowAction!.onActivate(row)
                      else if (props.expansion && !controlsDisabled) props.expansion.onToggle(row)
                    }}
                  >
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className={column.className}
                        style={{ textAlign: column.align }}
                      >
                        {column.render(row)}
                      </td>
                    ))}
                    {hasControls && (
                      <td className="data-table-actions">
                        <div className="row-actions">
                          {props.onEditRow && (
                            <button
                              type="button"
                              className="icon-button"
                              disabled={!canEdit(row, false)}
                              aria-disabled={!canEdit(row)}
                              aria-label={labels?.edit ?? t('editRow')}
                              title={labels?.edit ?? t('editRow')}
                              onPointerDown={(event) => {
                                if (editing) event.preventDefault()
                              }}
                              onClick={(event) => {
                                event.preventDefault()
                                if (canEdit(row)) props.onEditRow?.(row)
                              }}
                            >
                              <Pencil size={18} />
                            </button>
                          )}
                          {props.onDeleteRow && (
                            <button
                              type="button"
                              className="icon-button danger-action"
                              disabled={controlsDisabled || props.canDeleteRow?.(row) === false}
                              aria-disabled={props.isRowBusy?.(row) || undefined}
                              aria-label={labels?.delete ?? t('deleteRow')}
                              title={
                                props.canDeleteRow?.(row) === false
                                  ? (labels?.deleteDisabled ?? labels?.delete ?? t('deleteRow'))
                                  : (labels?.delete ?? t('deleteRow'))
                              }
                              onClick={() => {
                                if (!props.isRowBusy?.(row)) props.onDeleteRow?.(row)
                              }}
                            >
                              <Trash2 size={18} />
                            </button>
                          )}
                          {props.expansion && (
                            <button
                              type="button"
                              className="icon-button data-table-expand"
                              disabled={controlsDisabled}
                              aria-expanded={props.expansion.isExpanded(row)}
                              aria-label={t(
                                props.expansion.isExpanded(row)
                                  ? 'collapseProject'
                                  : 'expandProject',
                              )}
                              onClick={() => props.expansion!.onToggle(row)}
                            >
                              {props.expansion.isExpanded(row) ? (
                                <ChevronUp size={18} />
                              ) : (
                                <ChevronDown size={18} />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                  {props.expansion?.isExpanded(row) && (
                    <tr className="data-table-expanded">
                      <td colSpan={columnCount}>{props.expansion.render(row)}</td>
                    </tr>
                  )}
                </Fragment>
              ),
            )
          )}
        </tbody>
        {!stateMessage && columns.some((column) => column.footer !== undefined) && (
          <tfoot>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  style={{ textAlign: column.align }}
                  className={column.className}
                >
                  {column.footer}
                </th>
              ))}
              {hasControls && <td />}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
  return (
    <section className={'panel list-panel data-table ' + (props.className ?? '')}>
      <header className="data-table-header">
        <div className="data-table-heading-content">
          <div className="data-table-title-row">
            <h2>
              {title}
              {props.count !== undefined && <span className="data-table-count">{props.count}</span>}
            </h2>
            {props.headingActions}
          </div>
          {props.description && <div className="data-table-description">{props.description}</div>}
        </div>
        {props.mode === 'editable' && props.onToggleCreate && (
          <button
            type="button"
            className="icon-button data-table-tool"
            disabled={busy}
            title={adding ? t('cancel') : (labels?.create ?? t('createRow'))}
            aria-label={adding ? t('cancel') : (labels?.create ?? t('createRow'))}
            aria-expanded={adding}
            onPointerDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.preventDefault()
              props.onToggleCreate?.()
            }}
          >
            {adding ? <X size={24} strokeWidth={2.5} /> : <Plus size={24} strokeWidth={2.5} />}
          </button>
        )}
      </header>
      {(props.search || props.toolbar || props.onRefresh) && (
        <div className="data-table-toolbar">
          {props.search && (
            <div className="data-table-search">
              <TextInput
                label={props.search.label}
                placeholder={props.search.placeholder}
                value={props.search.value}
                disabled={controlsDisabled}
                onChange={props.search.onChange}
                action={<Search size={18} aria-hidden="true" />}
              />
            </div>
          )}
          {props.toolbar}
          {props.onRefresh && (
            <button
              type="button"
              className="icon-button data-table-tool"
              disabled={props.refreshDisabled ?? controlsDisabled}
              aria-label={t('refresh')}
              title={t('refresh')}
              onClick={() => props.onRefresh?.()}
            >
              <RefreshCw size={22} strokeWidth={2.5} />
            </button>
          )}
        </div>
      )}
      {props.notice && <div className="data-table-notice">{props.notice}</div>}
      <div className="data-table-body">{props.body ?? viewport}</div>
      {props.footer && <div className="data-table-footer">{props.footer}</div>}
    </section>
  )
}
