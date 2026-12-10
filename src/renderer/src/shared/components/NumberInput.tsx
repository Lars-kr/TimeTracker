import { useId, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { NumberBase } from './NumberBase'

type Props = Omit<ComponentProps<typeof NumberBase>, 'locale'> & { label: string; error?: string }

export function NumberInput({ label, error, id, ...props }: Props) {
  const generatedId = useId()
  const { i18n } = useTranslation()
  const inputId = id ?? generatedId
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <NumberBase
        {...props}
        id={inputId}
        locale={i18n.language === 'nb' ? 'nb-NO' : 'en-GB'}
        isInvalid={!!error}
        ariaDescribedBy={error ? inputId + '-error' : undefined}
      />
      {error && (
        <span className="field-error" id={inputId + '-error'}>
          {error}
        </span>
      )}
    </div>
  )
}
