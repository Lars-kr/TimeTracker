import { Pencil, Save, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Operations } from '../../../../../shared/contracts'
import { TextInput } from '../../../shared/components/TextInput'

type CategoryEdit = Operations['renameCategory']['input']

interface Props {
  names: string[]
  editing?: CategoryEdit
  busy: boolean
  creating: boolean
  onEdit: (name: string) => void
  onDelete: (name: string) => void
  onChange: (value: CategoryEdit) => void
  onSave: () => Promise<void>
  onCancel: () => void
}

export function CategoryList({
  names,
  editing,
  busy,
  creating,
  onEdit,
  onDelete,
  onChange,
  onSave,
  onCancel,
}: Props) {
  const { t } = useTranslation()

  return (
    <ul className="category-list" aria-label={t('categories')}>
      {names.map((name) => (
        <li key={name}>
          {editing?.previousName === name ? (
            <form
              className="category-edit-form"
              onSubmit={(event) => {
                event.preventDefault()
                void onSave()
              }}
            >
              <TextInput
                autoFocus
                label={t('categoryName')}
                value={editing.name}
                required
                maxLength={100}
                disabled={busy}
                onChange={(value) => onChange({ ...editing, name: value })}
              />
              <button
                type="submit"
                className="icon-button"
                disabled={busy || !editing.name.trim()}
                aria-label={t('saveCategory')}
                title={t('saveCategory')}
              >
                <Save size={18} />
              </button>
              <button
                type="button"
                className="icon-button"
                disabled={busy}
                onClick={onCancel}
                aria-label={t('cancel')}
                title={t('cancel')}
              >
                <X size={18} />
              </button>
            </form>
          ) : (
            <>
              <span className="category-name">{name}</span>
              <button
                type="button"
                className="icon-button"
                disabled={busy || creating || !!editing}
                onClick={() => onEdit(name)}
                aria-label={`${t('editCategory')}: ${name}`}
                title={t('editCategory')}
              >
                <Pencil size={18} />
              </button>
              <button
                type="button"
                className="icon-button danger-action"
                disabled={busy || creating || !!editing}
                onClick={() => onDelete(name)}
                aria-label={`${t('deleteCategory')}: ${name}`}
                title={t('deleteCategory')}
              >
                <Trash2 size={18} />
              </button>
            </>
          )}
        </li>
      ))}
    </ul>
  )
}
