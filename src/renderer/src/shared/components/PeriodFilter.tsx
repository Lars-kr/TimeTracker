import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PeriodSelection } from '../dateRange'
import { TextInput } from './TextInput'

interface Props {
  value: PeriodSelection
  onChange: (value: PeriodSelection) => void
  disabled?: boolean
  showPresets?: boolean
  trailing?: ReactNode
}

export function PeriodFilter({
  value,
  onChange,
  disabled = false,
  showPresets = true,
  trailing,
}: Props) {
  const { t } = useTranslation()
  return (
    <>
      {showPresets && (
        <div className="period-filter-toolbar">
          <div className="periods" role="group" aria-label={t('periodFilter')}>
            {(['today', 'week', 'month', 'year', 'custom'] as const).map((period) => (
              <button
                key={period}
                type="button"
                disabled={disabled}
                aria-pressed={value.period === period}
                className={value.period === period ? 'selected' : ''}
                onClick={() => onChange({ ...value, period })}
              >
                {t(period)}
              </button>
            ))}
          </div>
          {trailing}
        </div>
      )}
      {(!showPresets || value.period === 'custom') && (
        <div className="date-range">
          <TextInput
            label={t('from')}
            type="date"
            value={value.from}
            disabled={disabled}
            onChange={(from) => onChange({ ...value, from })}
          />
          <TextInput
            label={t('to')}
            type="date"
            value={value.to}
            disabled={disabled}
            onChange={(to) => onChange({ ...value, to })}
          />
        </div>
      )}
    </>
  )
}
