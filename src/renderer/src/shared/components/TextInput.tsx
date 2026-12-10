import { useId, useState, type ComponentPropsWithoutRef, type ReactNode, type Ref } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'onChange'> & {
  label: string
  onChange: (value: string) => void
  helpText?: string
  error?: string
  action?: ReactNode
  inputRef?: Ref<HTMLInputElement>
}

const timePattern = '([01][0-9]|2[0-3]):[0-5][0-9]'

function normalizeTime(value: string) {
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(value) ?? /^(\d{2})(\d{2})$/.exec(value)
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return value
  return match[1].padStart(2, '0') + ':' + match[2].padStart(2, '0')
}

/** Adapted from pck-access-hub TextInput/TextBase and PasswordInput. */
export function TextInput({
  label,
  onChange,
  helpText,
  error,
  action,
  inputRef,
  id,
  type = 'text',
  className = '',
  ...props
}: Props) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const [visible, setVisible] = useState(false)
  const { t } = useTranslation()
  const isTime = type === 'time'
  return (
    <div className={`field ${className}`}>
      <label htmlFor={inputId}>{label}</label>
      <div className="input-with-action">
        <input
          {...props}
          ref={inputRef}
          id={inputId}
          // Native time controls can display AM/PM regardless of the element's language.
          type={isTime || (type === 'password' && visible) ? 'text' : type}
          lang={type === 'date' || type === 'time' ? 'nb-NO' : props.lang}
          inputMode={isTime ? 'numeric' : props.inputMode}
          pattern={isTime ? timePattern : props.pattern}
          placeholder={isTime ? 'HH:mm' : props.placeholder}
          maxLength={isTime ? 5 : props.maxLength}
          title={isTime ? t('timeFormatHint') : props.title}
          className={`input-base ${error ? 'input-error' : ''}`}
          aria-invalid={!!error || undefined}
          aria-describedby={error || helpText ? `${inputId}-help` : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={(event) => {
            if (isTime) {
              const normalized = normalizeTime(event.currentTarget.value)
              if (normalized !== event.currentTarget.value) onChange(normalized)
            }
            props.onBlur?.(event)
          }}
          onKeyDown={(event) => {
            props.onKeyDown?.(event)
            if (
              !isTime ||
              event.defaultPrevented ||
              props.readOnly ||
              (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')
            )
              return
            const input = event.currentTarget
            const normalized = normalizeTime(input.value)
            if (!new RegExp('^' + timePattern + '$').test(normalized)) return
            event.preventDefault()
            const hour = (input.selectionStart ?? 0) < 3
            const current = Number(normalized.slice(0, 2)) * 60 + Number(normalized.slice(3))
            const delta = (event.key === 'ArrowUp' ? 1 : -1) * (hour ? 60 : 1)
            const minutes = (current + delta + 1440) % 1440
            onChange(
              String(Math.floor(minutes / 60)).padStart(2, '0') +
                ':' +
                String(minutes % 60).padStart(2, '0'),
            )
            requestAnimationFrame(() => input.setSelectionRange(hour ? 0 : 3, hour ? 2 : 5))
          }}
        />
        {type === 'password' && (
          <button
            type="button"
            className="icon-button password-toggle"
            disabled={props.disabled}
            aria-label={t(visible ? 'hidePassword' : 'showPassword')}
            onClick={() => setVisible((value) => !value)}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
        {action}
      </div>
      {(error || helpText) && (
        <span id={`${inputId}-help`} className={error ? 'field-error' : 'field-help'}>
          {error || helpText}
        </span>
      )}
    </div>
  )
}
