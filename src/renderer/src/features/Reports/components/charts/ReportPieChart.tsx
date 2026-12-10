import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { defineChart } from '@tanstack/charts'
import { pie, polar, radialArc, radialText } from '@tanstack/charts/polar'
import { Chart } from '@tanstack/charts/react'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { tooltip } from '@tanstack/charts/tooltip'
import { duration } from '../../../../shared/format'
import type { ReportChartProps } from '../../types/reportChart'
import { reportChartTheme } from '../../utils/chartTheme'

export function ReportPieChart({ series, width, height, label }: ReportChartProps) {
  const { t, i18n } = useTranslation()

  const definition = useMemo(() => {
    const slices = pie(series, {
      value: 'minutes',
      gapAngle: Math.min(0.012, 1 / Math.max(1, series.length)),
    })
    const percent = new Intl.NumberFormat(i18n.language, {
      style: 'percent',
      maximumFractionDigits: 1,
    })

    return defineChart({
      marks: [
        polar({
          radiusRatio: 0.9,
          inset: 8,
          marks: [
            radialArc(slices, {
              key: 'id',
              color: 'id',
              fill: (row) => row.color,
              innerRadius: 0,
              stroke: '#232a32',
              strokeWidth: 1,
            }),
            radialText(
              slices.filter((row) => row.fraction >= 0.05),
              {
                className: 'report-pie-percentages',
                key: 'id',
                color: 'id',
                angle: 'angle',
                radius: 0.67,
                text: (row) => percent.format(row.fraction),
                fill: '#ffffff',
                fontSize: 13,
                fontWeight: 600,
                anchor: 'middle',
                baseline: 'middle',
              },
            ),
          ],
          scales: {
            angle: { scale: scaleLinear().domain([0, 2 * Math.PI]) },
            radius: { scale: scaleLinear().domain([0, 1]) },
          },
        }),
      ],
      scales: { x: null, y: null },
      color: {
        domain: series.map((row) => row.id),
        range: series.map((row) => row.color),
      },
      theme: reportChartTheme,
      tooltip: {
        use: tooltip,
        className: 'report-chart-tooltip',
        content: (points) => ({
          title: points[0]?.datum.fullLabel,
          rows: points.flatMap((point) => [
            {
              label: t('duration'),
              value: duration(point.datum.minutes),
              color: point.datum.color,
            },
            {
              label: t('chartShare'),
              value: percent.format(point.datum.fraction),
            },
          ]),
        }),
      },
    })
  }, [series, t, i18n.language])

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
