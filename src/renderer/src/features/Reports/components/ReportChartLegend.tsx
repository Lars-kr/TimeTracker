import { useTranslation } from 'react-i18next'
import type { ReportRow } from '../../../../../shared/contracts'
import { duration } from '../../../shared/format'
import type { ReportChartSeries } from '../types/reportChart'
import { projectColor } from '../utils/chartColors'

interface Props {
  projects: ReportRow[]
  series: ReportChartSeries[]
  hidden: ReadonlySet<string>
  detailed: boolean
  onToggle: (id: string) => void
}

export function ReportChartLegend({ projects, series, hidden, detailed, onToggle }: Props) {
  const { t } = useTranslation()

  function legendItem(row: ReportChartSeries) {
    const visible = !hidden.has(row.id)
    return (
      <button
        key={row.id}
        type="button"
        title={row.fullLabel}
        aria-label={row.fullLabel}
        aria-pressed={visible}
        className={visible ? '' : 'series-hidden'}
        onClick={() => onToggle(row.id)}
      >
        <span className="chart-swatch" style={{ backgroundColor: row.color }} aria-hidden="true" />
        <span>{row.label}</span>
        <span className="mono">{duration(row.minutes)}</span>
      </button>
    )
  }

  if (!series.length) return null

  return (
    <div
      className={'chart-legend ' + (detailed ? 'chart-legend-grouped' : '')}
      role="group"
      aria-label={t('chartLegend')}
      tabIndex={0}
    >
      {detailed
        ? projects.map((parent) => {
            const children = series.filter((row) => row.projectId === parent.projectId)
            if (!children.length) return null

            const visibleMinutes = children
              .filter((row) => !hidden.has(row.id))
              .reduce((sum, row) => sum + row.minutes, 0)

            return (
              <div className="chart-legend-project" key={parent.projectId}>
                <div className="chart-legend-project-heading">
                  <span
                    className="chart-swatch"
                    style={{ backgroundColor: projectColor(parent.projectId) }}
                    aria-hidden="true"
                  />
                  <strong>{parent.projectName}</strong>
                  <span className="mono">{duration(visibleMinutes)}</span>
                </div>
                <div className="chart-legend-items">{children.map(legendItem)}</div>
              </div>
            )
          })
        : series.map(legendItem)}
    </div>
  )
}
