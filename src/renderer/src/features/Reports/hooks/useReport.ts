import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { workspaceKey } from '../../../core/queries/queryClient'
import type { PeriodSelection } from '../../../shared/dateRange'
import { reportRange } from '../utils/reportRange'

export function useReport(selection: PeriodSelection) {
  let range: ReturnType<typeof reportRange> | undefined
  try {
    range = reportRange(selection)
  } catch {
    /* Display invalidRange without making a request. */
  }
  const query = useQuery({
    queryKey: [...workspaceKey, 'reports', range?.request],
    queryFn: async () => ({
      report: await window.timeTracker.invoke('report', range!.request),
      range: range!,
    }),
    enabled: !!range,
    // Keep the chart and its matching date labels together while the next period loads.
    placeholderData: range ? keepPreviousData : undefined,
    // Reports remain snapshots, refreshed when the page is reopened.
    staleTime: 0,
  })
  return {
    ...query,
    data: query.data?.report,
    range: query.data?.range ?? range,
    error: range ? query.error : new Error('invalidRange'),
  }
}
