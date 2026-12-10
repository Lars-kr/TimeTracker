import type { ReportBucket, ReportRequest } from '../../../../../shared/contracts'
import { resolveDateRange, type PeriodSelection } from '../../../shared/dateRange'

import type { BucketUnit } from '../types/reportChart'

export function reportRange(selection: PeriodSelection): {
  request: ReportRequest
  unit: BucketUnit
  start: Date
  lastDay: Date
} {
  const { start, end, lastDay } = resolveDateRange(selection)
  const unit: BucketUnit =
    start.toDateString() === lastDay.toDateString()
      ? 'hour'
      : selection.period === 'year' || end.getTime() - start.getTime() > 62 * 86400000
        ? 'month'
        : 'day'
  const buckets: ReportBucket[] = []
  let cursor = new Date(start)
  while (cursor < end) {
    let next = new Date(cursor)
    // Fixed elapsed hours cover repeated/missing local hours at daylight-saving changes.
    if (unit === 'hour') next = new Date(cursor.getTime() + 3600000)
    else if (unit === 'day') next.setDate(next.getDate() + 1)
    else {
      next.setDate(1)
      next.setMonth(next.getMonth() + 1)
    }
    if (next > end) next = new Date(end)
    buckets.push({ from: cursor.toISOString(), to: next.toISOString() })
    cursor = next
  }
  return {
    request: { from: start.toISOString(), to: end.toISOString(), buckets },
    unit,
    start,
    lastDay,
  }
}
