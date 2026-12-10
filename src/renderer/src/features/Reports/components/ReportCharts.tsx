import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Report } from '../../../../../shared/contracts'
import { CustomDropdown } from '../../../shared/components/CustomDropdown'
import { PeriodFilter } from '../../../shared/components/PeriodFilter'
import { RequestError } from '../../../shared/components/RequestError'
import type { PeriodSelection } from '../../../shared/dateRange'
import { duration } from '../../../shared/format'
import { useReportChartData } from '../hooks/useReportChartData'
import type { BucketUnit, ReportChartType } from '../types/reportChart'
import { ReportBarChart } from './charts/ReportBarChart'
import { ReportLineChart } from './charts/ReportLineChart'
import { ReportPieChart } from './charts/ReportPieChart'
import { ReportChartLegend } from './ReportChartLegend'
import { ReportChartTabs } from './ReportChartTabs'

interface Props {
  report?: Report
  rangeLabel: string
  unit: BucketUnit
  selection: PeriodSelection
  onSelectionChange: (selection: PeriodSelection) => void
  loading: boolean
  updating: boolean
  error: unknown
}

export default function ReportCharts({
  report,
  rangeLabel,
  unit,
  selection,
  onSelectionChange,
  loading,
  updating,
  error,
}: Props) {
  const { t } = useTranslation()
  const [type, setType] = useState<ReportChartType>('bar')
  const [projectId, setProjectId] = useState('all')
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 })
  const plot = useRef<HTMLDivElement>(null)
  const id = useId()

  const selectedProjectId = report?.rows.some((row) => row.projectId === projectId)
    ? projectId
    : 'all'
  const { projects, series, points, detailed } = useReportChartData(report, type, selectedProjectId)
  const visible = useMemo(() => series.filter((row) => !hidden.has(row.id)), [series, hidden])
  const visibleMinutes = visible.reduce((sum, row) => sum + row.minutes, 0)
  const chartLabel = t('chart.' + type) + ' · ' + rangeLabel
  const explanation = {
    bar: 'chartStackedHint',
    pie: 'chartSegmentedHint',
    line: detailed ? 'chartLineDetailHint' : 'chartLineOverviewHint',
  }[type]

  useLayoutEffect(() => {
    const element = plot.current!
    function resize() {
      const bounds = element.getBoundingClientRect()
      const width = Math.floor(bounds.width)
      const height = Math.floor(bounds.height)
      setSize((current) =>
        current.width === width && current.height === height ? current : { width, height },
      )
    }

    const observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()

    return () => observer.disconnect()
  }, [])

  function toggleSeries(seriesId: string) {
    setHidden((current) => {
      const next = new Set(current)
      if (next.has(seriesId)) next.delete(seriesId)
      else next.add(seriesId)
      return next
    })
  }

  function renderPlot() {
    if (error) return <RequestError error={error} />
    if (loading)
      return (
        <p className="chart-empty" role="status">
          {t('loading')}
        </p>
      )
    if (!series.length) return <p className="chart-empty">{t('emptyReport')}</p>
    if (!visible.length) return <p className="chart-empty">{t('chartChooseSeries')}</p>
    if (width <= 0 || height <= 0) return null

    switch (type) {
      case 'bar':
        return <ReportBarChart series={visible} width={width} height={height} label={chartLabel} />
      case 'pie':
        return <ReportPieChart series={visible} width={width} height={height} label={chartLabel} />
      case 'line':
        return (
          <ReportLineChart
            series={visible}
            points={points}
            buckets={report?.buckets ?? []}
            unit={unit}
            width={width}
            height={height}
            label={chartLabel}
          />
        )
    }
  }

  return (
    <div className="report-charts">
      <div className="chart-controls">
        <div className="chart-period-filter">
          <PeriodFilter value={selection} onChange={onSelectionChange} />
        </div>
        <CustomDropdown
          label={t('chartProjectFilter')}
          value={selectedProjectId}
          onChange={(value) => {
            setProjectId(value)
            setHidden(new Set())
          }}
          options={[
            { value: 'all', label: t('chartAllProjects') },
            ...projects.map((row) => ({ value: row.projectId, label: row.projectName })),
          ]}
        />
      </div>

      <div className="chart-toolbar">
        <ReportChartTabs
          id={id}
          type={type}
          lineAvailable={(report?.buckets.length ?? 0) > 0}
          onChange={setType}
        />
        <div className="chart-meta">
          <span>
            {rangeLabel}
            {updating && <span role="status"> · {t('loading')}</span>}
          </span>
          <span>
            {t('chartVisibleTotal')}{' '}
            <strong className="mono">{loading || error ? '—' : duration(visibleMinutes)}</strong>
          </span>
        </div>
      </div>

      <p className="chart-explanation">{t(explanation)}</p>

      <div
        id={id + '-panel'}
        className="chart-panel"
        role="tabpanel"
        aria-labelledby={id + '-' + type}
        aria-busy={loading || updating}
      >
        <div className="report-plot" ref={plot}>
          {renderPlot()}
        </div>
        <ReportChartLegend
          projects={projects}
          series={series}
          hidden={hidden}
          detailed={detailed}
          onToggle={toggleSeries}
        />
      </div>

      {(report?.unresolvedSessions ?? 0) > 0 && (
        <p className="chart-note">{t('unresolvedReport')}</p>
      )}
    </div>
  )
}
