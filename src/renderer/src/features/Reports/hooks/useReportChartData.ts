import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { Report } from '../../../../../shared/contracts'
import type { ReportChartPoint, ReportChartSeries, ReportChartType } from '../types/reportChart'
import { projectColor, subProjectColor } from '../utils/chartColors'

function childKey(projectId: string, childId: string | null) {
  return projectId + ':' + (childId ?? 'direct')
}

const emptyReport: Report = {
  rows: [],
  subProjectRows: [],
  unresolvedSessions: 0,
  buckets: [],
  points: [],
  subProjectPoints: [],
}

export function useReportChartData(
  source: Report | undefined,
  type: ReportChartType,
  projectId: string,
) {
  const report = source ?? emptyReport
  const { t, i18n } = useTranslation()
  const detailed = type !== 'line' || projectId !== 'all'
  const projects = useMemo(() => report.rows.filter((row) => row.minutes > 0), [report.rows])

  const series = useMemo<ReportChartSeries[]>(() => {
    if (!detailed) {
      return report.rows
        .filter((row) => row.minutes > 0)
        .map((row) => ({
          ...row,
          id: 'project:' + row.projectId,
          label: row.projectName,
          fullLabel: row.projectName,
          color: projectColor(row.projectId),
        }))
    }

    const collator = new Intl.Collator(i18n.language, { numeric: true, sensitivity: 'base' })

    return report.rows.flatMap((parent) => {
      const children = report.subProjectRows.filter(
        (child) =>
          child.projectId === parent.projectId &&
          child.minutes > 0 &&
          (projectId === 'all' || child.projectId === projectId),
      )
      children.sort((a, b) =>
        collator.compare(
          a.subProjectName ?? t('noSubProject'),
          b.subProjectName ?? t('noSubProject'),
        ),
      )

      return children.map((child) => {
        const label = child.subProjectName ?? t('noSubProject')
        return {
          ...child,
          id: childKey(child.projectId, child.subProjectId),
          label,
          fullLabel: child.projectName + ' / ' + label,
          color: subProjectColor(child.projectId, child.subProjectId),
        }
      })
    })
  }, [report, detailed, projectId, t, i18n.language])

  const points = useMemo<ReportChartPoint[]>(() => {
    if (detailed) {
      return report.subProjectPoints.map((point) => ({
        ...point,
        seriesId: childKey(point.projectId, point.subProjectId),
      }))
    }
    return report.points.map((point) => ({
      ...point,
      seriesId: 'project:' + point.projectId,
    }))
  }, [report, detailed])

  return { projects, series, points, detailed }
}
