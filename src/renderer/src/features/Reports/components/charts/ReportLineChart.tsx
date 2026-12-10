import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { defineChart, lineY } from '@tanstack/charts'
import { Chart } from '@tanstack/charts/react'
import { scalePoint } from '@tanstack/charts/scales/point'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { tooltip } from '@tanstack/charts/tooltip'
import { duration } from '../../../../shared/format'
import type { BucketUnit, ReportChartDatum, ReportLineChartProps } from '../../types/reportChart'
import { reportChartTheme } from '../../utils/chartTheme'

function bucketDateOptions(unit: BucketUnit, full: boolean): Intl.DateTimeFormatOptions {
  if (unit === 'hour') {
    return full
      ? {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
          timeZoneName: 'short',
        }
      : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
  }
  if (unit === 'month') return { month: 'short', year: 'numeric' }
  return { day: 'numeric', month: 'short', ...(full ? { year: 'numeric' } : {}) }
}

export function ReportLineChart({
  series,
  points,
  buckets,
  unit,
  width,
  height,
  label,
}: ReportLineChartProps) {
  const { t, i18n } = useTranslation()

  const definition = useMemo(() => {
    const values = new Map(
      points.map((point) => [point.seriesId + ':' + point.bucketIndex, point.minutes]),
    )
    const axisDate = new Intl.DateTimeFormat('nb-NO', bucketDateOptions(unit, false))
    const tooltipDate = new Intl.DateTimeFormat('nb-NO', bucketDateOptions(unit, true))
    const data: ReportChartDatum[] = series.flatMap((row) =>
      buckets.map((bucket, index) => ({
        ...row,
        x: String(index),
        title: tooltipDate.format(new Date(bucket.from)),
        minutes: values.get(row.id + ':' + index) ?? 0,
      })),
    )
    const maximum = data.reduce((max, row) => Math.max(max, row.minutes), 5)

    return defineChart({
      marks: series.map((row) =>
        lineY(
          data.filter((point) => point.id === row.id),
          {
            id: row.id,
            x: 'x',
            y: 'minutes',
            z: 'id',
            stroke: row.color,
            strokeWidth: 2.5,
            points: true,
          },
        ),
      ),
      scales: {
        x: {
          scale: () => scalePoint().padding(0.3),
          axis: {
            ticks: {
              format: (value) => axisDate.format(new Date(buckets[Number(value)].from)),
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
      focus: 'group-x',
      theme: reportChartTheme,
      tooltip: {
        use: tooltip,
        className: 'report-chart-tooltip',
        content: (hits) => ({
          title: hits[0]?.datum.title,
          rows: hits.map((point) => ({
            label: point.datum.label,
            value: duration(point.datum.minutes),
            color: point.datum.color,
          })),
        }),
      },
    })
  }, [series, points, buckets, unit, t, i18n.language])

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
