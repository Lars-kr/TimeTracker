import { formatDate, localInput } from './format'

export type Period = 'today' | 'week' | 'month' | 'year' | 'custom'
export interface PeriodSelection {
  period: Period
  from: string
  to: string
}

export function initialPeriodSelection(): PeriodSelection {
  const today = localInput(new Date().toISOString()).slice(0, 10)
  return { period: 'today', from: today, to: today }
}

export function resolveDateRange({ period, from, to }: PeriodSelection) {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  if (period === 'week') {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    end.setTime(start.getTime())
    end.setDate(end.getDate() + 7)
  }
  if (period === 'month') {
    start.setDate(1)
    end.setTime(start.getTime())
    end.setMonth(end.getMonth() + 1)
  }
  if (period === 'year') {
    start.setMonth(0, 1)
    end.setTime(start.getTime())
    end.setFullYear(end.getFullYear() + 1)
  }
  if (period === 'custom') {
    start.setTime(new Date(from + 'T00:00:00').getTime())
    end.setTime(new Date(to + 'T00:00:00').getTime())
    end.setDate(end.getDate() + 1)
  }
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    start >= end ||
    end.getTime() - start.getTime() > 3660 * 86400000
  )
    throw new Error('invalidRange')
  return { start, end, lastDay: new Date(end.getTime() - 1) }
}

export function formatDateRange(range: { start: Date; lastDay: Date }, _language?: string) {
  return formatDate(range.start) + ' – ' + formatDate(range.lastDay)
}
