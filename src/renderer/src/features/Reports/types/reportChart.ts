import type { ReportBucket, ReportRow } from '../../../../../shared/contracts'

export type ReportChartType = 'line' | 'bar' | 'pie'
export type BucketUnit = 'hour' | 'day' | 'month'

export interface ReportChartSeries extends ReportRow {
  id: string
  label: string
  fullLabel: string
  color: string
}

export interface ReportChartPoint {
  seriesId: string
  bucketIndex: number
  minutes: number
}

export interface ReportChartDatum extends ReportChartSeries {
  x: string
  title: string
}

export interface ReportChartProps {
  series: ReportChartSeries[]
  width: number
  height: number
  label: string
}

export interface ReportLineChartProps extends ReportChartProps {
  points: ReportChartPoint[]
  buckets: ReportBucket[]
  unit: BucketUnit
}
