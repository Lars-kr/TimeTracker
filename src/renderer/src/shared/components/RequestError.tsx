import { useTranslation } from 'react-i18next'
import { errorCode } from '../errorCode'

export function RequestError({ error }: { error: unknown }) {
  const { t } = useTranslation()
  if (!error) return null
  return (
    <p className="error" role="alert">
      {t('errors.' + errorCode(error), { defaultValue: t('errors.requestFailed') })}
    </p>
  )
}
