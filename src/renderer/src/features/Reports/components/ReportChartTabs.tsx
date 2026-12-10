import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ChartColumn, ChartLine, ChartPie } from 'lucide-react'
import type { ReportChartType } from '../types/reportChart'

interface Props {
  id: string
  type: ReportChartType
  lineAvailable: boolean
  onChange: (type: ReportChartType) => void
}

const chartTypes = [
  { type: 'line', icon: ChartLine },
  { type: 'bar', icon: ChartColumn },
  { type: 'pie', icon: ChartPie },
] as const

export function ReportChartTabs({ id, type, lineAvailable, onChange }: Props) {
  const { t } = useTranslation()

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()

    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    )
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    let index: number

    if (event.key === 'Home') index = 0
    else if (event.key === 'End') index = buttons.length - 1
    else index = (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length

    buttons[index]?.focus()
    buttons[index]?.click()
  }

  return (
    <div
      className="chart-tabs"
      role="tablist"
      aria-label={t('chartTypes')}
      onKeyDown={handleKeyDown}
    >
      {chartTypes.map(({ type: kind, icon: Icon }) => {
        const unavailable = kind === 'line' && !lineAvailable
        return (
          <button
            type="button"
            key={kind}
            role="tab"
            id={id + '-' + kind}
            aria-controls={id + '-panel'}
            tabIndex={type === kind ? 0 : -1}
            aria-selected={type === kind}
            className={type === kind ? 'selected' : ''}
            disabled={unavailable}
            title={unavailable ? t('chartsRestartRequired') : undefined}
            onClick={() => onChange(kind)}
          >
            <Icon size={17} />
            {t('chart.' + kind)}
          </button>
        )
      })}
    </div>
  )
}
