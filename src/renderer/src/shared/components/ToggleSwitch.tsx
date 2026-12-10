import { useTranslation } from 'react-i18next'

interface Props {
  checked: boolean
  label: string
  disabled?: boolean
  pending?: boolean
  preserveFocus?: boolean
  onChange: (checked: boolean) => void
}

/** Adapted from access-hub's ToggleSwitchBase with native switch semantics. */
export function ToggleSwitch({
  checked,
  label,
  disabled,
  pending,
  preserveFocus,
  onChange,
}: Props) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={'toggle-switch ' + (checked ? 'checked' : '')}
      disabled={disabled}
      aria-disabled={disabled || pending || undefined}
      aria-busy={pending || undefined}
      onPointerDown={(event) => {
        if (preserveFocus) event.preventDefault()
      }}
      onClick={() => {
        if (!disabled && !pending) onChange(!checked)
      }}
    >
      <span className="toggle-label" aria-hidden="true">
        {t(checked ? 'shown' : 'hidden')}
      </span>
      <span className="toggle-thumb" />
    </button>
  )
}
