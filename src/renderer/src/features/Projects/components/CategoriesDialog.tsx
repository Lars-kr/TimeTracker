import { useEffect, useRef, useState } from 'react'
import { Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import toast, { Toaster } from 'react-hot-toast'
import type { Operations } from '../../../../../shared/contracts'
import { useUnsavedChanges } from '../../../core/navigation/useUnsavedChanges'
import { ModalOverlay } from '../../../shared/components/ModalOverlay'
import { RequestError } from '../../../shared/components/RequestError'
import { TextInput } from '../../../shared/components/TextInput'
import { errorCode } from '../../../shared/errorCode'
import {
  useCategories,
  useCreateCategory,
  useDeleteCategory,
  useRenameCategory,
} from '../hooks/useCategories'
import { CategoryList } from './CategoryList'

interface Props {
  open: boolean
  onClose: () => void
  onRenamed: (previousName: string, name: string) => void
  onDeleted: (name: string) => void
}

export function CategoriesDialog({ open, onClose, onRenamed, onDeleted }: Props) {
  const { t, i18n } = useTranslation()
  const categories = useCategories()
  const create = useCreateCategory()
  const rename = useRenameCategory()
  const remove = useDeleteCategory()
  const [deleting, setDeleting] = useState<string>()
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<Operations['renameCategory']['input']>()
  const nameInput = useRef<HTMLInputElement>(null)
  const focusAfterSave = useRef(false)
  const collator = new Intl.Collator(i18n.language, { sensitivity: 'base' })
  const names = [...(categories.data ?? [])].sort(collator.compare)
  const busy = create.isPending || rename.isPending || remove.isPending

  useUnsavedChanges(open && (!!name.trim() || (!!editing && editing.name !== editing.previousName)))
  useEffect(() => {
    if (!open) toast.remove(undefined, 'categories')
  }, [open])
  useEffect(() => {
    if (open && !busy && !editing && !deleting && focusAfterSave.current && nameInput.current) {
      nameInput.current.focus()
      focusAfterSave.current = false
    }
  }, [open, busy, editing, deleting, name])

  async function add() {
    if (!name.trim() || busy || editing || !categories.data) return
    try {
      await create.mutateAsync(name.trim())
      focusAfterSave.current = true
      setName('')
      toast.success(t('categoryAdded'), { toasterId: 'categories' })
    } catch {
      // Keep the name available for correction or an explicit retry.
    }
  }

  async function saveName() {
    if (!editing?.name.trim() || busy) return
    try {
      const saved = await rename.mutateAsync({
        previousName: editing.previousName,
        name: editing.name.trim(),
      })
      onRenamed(saved.previousName, saved.name)
      setEditing(undefined)
      toast.success(t('categoryRenamed'), { toasterId: 'categories' })
    } catch {
      // Preserve the edit when the request fails.
    }
  }

  function cancelDelete() {
    setDeleting(undefined)
    remove.reset()
    toast.remove('delete-category-error', 'categories')
  }

  async function deleteCategory() {
    if (!deleting || busy) return
    toast.remove('delete-category-error', 'categories')
    try {
      const saved = await remove.mutateAsync(deleting)
      onDeleted(saved.name)
      setDeleting(undefined)
      toast.success(t('categoryDeleted'), { toasterId: 'categories' })
    } catch (error) {
      toast.error(t('errors.' + errorCode(error), { defaultValue: t('errors.requestFailed') }), {
        toasterId: 'categories',
        id: 'delete-category-error',
      })
    }
  }

  return (
    <ModalOverlay
      open={open}
      title={t(deleting ? 'deleteCategory' : 'categories')}
      busy={busy}
      onClose={deleting ? cancelDelete : onClose}
      initialFocusRef={nameInput}
    >
      <Toaster
        toasterId="categories"
        position="bottom-center"
        containerStyle={{ position: 'absolute' }}
        toastOptions={{ duration: 3500, className: 'app-toast' }}
      />
      <div className="stack">
        {deleting ? (
          <>
            <p>{t('deleteCategoryPrompt', { name: deleting })}</p>
            <div className="actions">
              <button type="button" autoFocus disabled={busy} onClick={cancelDelete}>
                {t('cancel')}
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={busy}
                onClick={() => void deleteCategory()}
              >
                <Trash2 size={16} />
                {t('deleteCategory')}
              </button>
            </div>
          </>
        ) : (
          <>
            <form
              className="category-create-form"
              onSubmit={(event) => {
                event.preventDefault()
                void add()
              }}
            >
              <TextInput
                inputRef={nameInput}
                label={t('newCategory')}
                placeholder={t('categoryName')}
                value={name}
                required
                maxLength={100}
                disabled={busy || !!editing}
                onChange={(value) => {
                  setName(value)
                  create.reset()
                }}
              />
              <button
                type="submit"
                className="primary"
                disabled={!name.trim() || busy || !!editing || !categories.data}
              >
                <Plus size={16} />
                {t('addCategory')}
              </button>
            </form>

            <p className="muted category-help">{t('categoriesHelp')}</p>
            <RequestError error={create.error ?? rename.error ?? categories.error} />

            <section className="category-section" aria-label={t('existingCategories')}>
              <div className="category-list-heading">
                <h3>
                  {t('existingCategories')}
                  <span className="data-table-count">{names.length}</span>
                </h3>
                <button
                  type="button"
                  className="icon-button"
                  disabled={categories.isFetching || busy || !!editing}
                  onClick={() => void categories.refetch()}
                  aria-label={t('refresh')}
                  title={t('refresh')}
                >
                  <RefreshCw size={18} />
                </button>
              </div>

              {categories.isPending ? (
                <p role="status">{t('loading')}</p>
              ) : names.length ? (
                <CategoryList
                  names={names}
                  editing={editing}
                  busy={busy}
                  creating={!!name.trim()}
                  onDelete={(category) => {
                    remove.reset()
                    toast.remove('delete-category-error', 'categories')
                    setDeleting(category)
                  }}
                  onEdit={(category) => {
                    create.reset()
                    rename.reset()
                    setEditing({ previousName: category, name: category })
                  }}
                  onChange={(value) => {
                    setEditing(value)
                    rename.reset()
                  }}
                  onSave={saveName}
                  onCancel={() => {
                    setEditing(undefined)
                    rename.reset()
                  }}
                />
              ) : !categories.error ? (
                <p className="muted">{t('emptyCategories')}</p>
              ) : null}
            </section>

            <div className="actions">
              <button type="button" disabled={busy} onClick={onClose}>
                {t('dismiss')}
              </button>
            </div>
          </>
        )}
      </div>
    </ModalOverlay>
  )
}
