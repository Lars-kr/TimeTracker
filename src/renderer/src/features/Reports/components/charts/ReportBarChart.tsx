import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { barY, defineChart, stack } from '@tanstack/charts'
import { Chart } from '@tanstack/charts/react'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { tooltip } from '@tanstack/charts/tooltip'
import { duration } from '../../../../shared/format'
import type { ReportChartDatum, ReportChartProps } from '../../types/reportChart'
import { reportChartTheme } from '../../utils/chartTheme'

export function ReportBarChart({ series, width, height, label }: ReportChartProps) {
  const { t } = useTranslation()

  const definition = useMemo(() => {
    const data: ReportChartDatum[] = series.map((row) => ({
      ...row,
      x: row.projectId,
      title: row.projectName,
    }))
    const projectNames = new Map(series.map((row) => [row.projectId, row.projectName]))
    const projectTotals = new Map<string, number>()
    for (const row of series) {
      projectTotals.set(row.projectId, (projectTotals.get(row.projectId) ?? 0) + row.minutes)
    }
    const maximum = Array.from(projectTotals.values()).reduce(
      (max, minutes) => Math.max(max, minutes),
      5,
    )

    return defineChart({
      marks: [
        barY(data, {
          x: 'x',
          y: 'minutes',
          z: 'id',
          key: 'id',
          fill: (row) => row.color,
          layout: stack(),
          maxThickness: 72,
          radius: { end: 4, stack: 'outer' },
        }),
      ],
      scales: {
        x: {
          scale: () => scaleBand().padding(0.3),
          axis: {
            ticks: {
              format: (value) => {
                const name = projectNames.get(String(value)) ?? String(value)
                return name.length > 22 ? name.slice(0, 21) + '…' : name
              },
            },
            tickLabels: { thin: { minGap: 18, priority: 'ends' } },
          },
        },
        y: {
          scale: scaleLinear().domain([0, maximum]),
          nice: true,
          grid: true,
          axis: {
            label: t('duration'),
            ticks: {
              count: 4,
              format: (value) => duration(Math.round(Number(value))),
            },
          },
        },
      },
      focus: 'nearest',
      theme: reportChartTheme,
      tooltip: {
        use: tooltip,
        className: 'report-chart-tooltip',
        content: (hits) => ({
          title: hits[0]?.datum.title,
          rows: hits.flatMap((point) => [
            {
              label: point.datum.label,
              value: duration(point.datum.minutes),
              color: point.datum.color,
            },
            {
              label: t('chartProjectTotal'),
              value: duration(projectTotals.get(point.datum.projectId) ?? 0),
            },
          ]),
        }),
      },
    })
  }, [series, t])

  return (
    <Chart
      definition={definition}
      width={width}
      height={height}
      ariaLabel={label}
      ariaDescription={t('chartKeyboardHint')}
    />
  )
}
