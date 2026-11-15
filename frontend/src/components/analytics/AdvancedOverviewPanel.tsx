import { useCallback } from 'react'
import { advancedAnalyticsClient, binLabel } from '@/lib/advancedAnalytics'
import { formatAnalyticsMetric as metric } from '@/lib/analytics'
import { useAdvancedResource } from '@/hooks/useAdvancedResource'
import { AdvancedBarChart } from '@/components/analytics/AdvancedBarChart'
import { AdvancedChartBoundary, AdvancedPanel, Empty, GeneratedAt, TableRegion, tableClass } from '@/components/analytics/AdvancedShared'

export function AdvancedOverviewPanel({ courseId }: { courseId: string }) {
  const resource = useAdvancedResource(useCallback(signal => advancedAnalyticsClient.overview(courseId, signal), [courseId]))
  const data = resource.data
  return <AdvancedPanel title="Phân tích toàn khóa" {...resource}>
    {data && <>
      <p className="mb-4 text-sm text-slate-600">Tổng hợp từ máy chủ cho {data.eligibleStudents} học viên đang học hoặc đã hoàn thành; độc lập với trang và bộ lọc tên học viên.</p>
      <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-2">
        <section data-testid="analytics-module-chart" aria-label="Tiến độ theo module" className="min-w-0">
          <h3 className="font-semibold">Tiến độ theo module</h3>
          {data.modules.length === 0 ? <Empty>Khóa học chưa có module.</Empty> : <>
            <AdvancedChartBoundary><AdvancedBarChart labels={data.modules.map(m => m.title)} values={data.modules.map(m => m.completionRate)} unit="Tỷ lệ hoàn thành (%)" percent /></AdvancedChartBoundary>
            <TableRegion label="Số liệu module"><table className={tableClass}>
              <caption className="sr-only">Tỷ lệ hoàn thành mọi bài bắt buộc trong từng module</caption>
              <thead><tr><th scope="col">Module</th><th scope="col">Bài bắt buộc</th><th scope="col">Hoàn thành / đủ điều kiện</th><th scope="col">Tỷ lệ</th></tr></thead>
              <tbody>{data.modules.map(m => <tr key={m.moduleId}><th scope="row">{m.title}</th><td>{m.requiredLessons}</td><td>{m.completedStudents} / {m.eligibleStudents}</td><td>{m.requiredLessons === 0 ? 'Module chưa có bài bắt buộc' : metric(m.completionRate, '%')}</td></tr>)}</tbody>
            </table></TableRegion>
          </>}
        </section>
        <section data-testid="analytics-score-histogram" aria-label="Phổ điểm quiz" className="min-w-0">
          <h3 className="font-semibold">Phổ điểm quiz</h3>
          <p className="my-2 text-sm text-slate-600">{data.scoreHistogram.sampleCount} cặp học viên/quiz đã nộp · Điểm cao nhất đã lưu của mỗi cặp.</p>
          {data.scoreHistogram.sampleCount === 0 && <Empty>Chưa có bài nộp.</Empty>}
          <AdvancedChartBoundary><AdvancedBarChart labels={data.scoreHistogram.bins.map(b => binLabel(b.lower, b.upper, b.upperInclusive))} values={data.scoreHistogram.bins.map(b => b.count)} unit="Cặp học viên/quiz" /></AdvancedChartBoundary>
          <table className="w-full text-sm [&_th]:py-2 [&_td]:py-2">
            <caption className="sr-only">Phổ điểm toàn khóa; ngoặc vuông bao gồm biên, ngoặc tròn không bao gồm biên</caption>
            <thead><tr><th scope="col" className="text-left">Khoảng điểm / 100</th><th scope="col" className="text-right">Số cặp</th></tr></thead>
            <tbody>{data.scoreHistogram.bins.map(b => <tr key={b.key} className="border-b"><th scope="row" className="text-left font-normal">{binLabel(b.lower, b.upper, b.upperInclusive)}</th><td className="text-right">{b.count}</td></tr>)}</tbody>
          </table>
        </section>
      </div>
      <GeneratedAt value={data.generatedAt} />
    </>}
  </AdvancedPanel>
}
