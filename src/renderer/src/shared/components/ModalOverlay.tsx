import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

interface Props {
  open: boolean
  title: string
  onClose: () => void
  busy?: boolean
  size?: 'default' | 'wide'
  className?: string
  initialFocusRef?: RefObject<HTMLElement | null>
  children: ReactNode
}

/** Access-hub's centered overlay treatment, using a native modal for focus trapping and inert background. */
export function ModalOverlay({
  open,
  title,
  onClose,
  busy = false,
  size = 'default',
  className = '',
  initialFocusRef,
  children,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const { t } = useTranslation()
  useEffect(() => {
    const element = dialog.current!
    if (open && !element.open) {
      element.showModal()
      initialFocusRef?.current?.focus({ preventScroll: true })
    }
    if (!open && element.open) element.close()
    return () => {
      if (element.open) element.close()
    }
  }, [open, initialFocusRef])
  return createPortal(
    <dialog
      ref={dialog}
      className={'modal-overlay' + (size === 'wide' ? ' modal-wide' : '') + ' ' + className}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget || busy) return
        const rect = event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          onClose()
      }}
    >
      <div className="modal-header">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label={t('dismiss')}
          disabled={busy}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <div className="modal-content">{children}</div>
    </dialog>,
    document.body,
  )
}
