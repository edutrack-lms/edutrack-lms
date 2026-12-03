import { useCallback, useState } from 'react'
import { advancedAnalyticsClient, reasonLabels, riskLabels } from '@/lib/advancedAnalytics'
import { formatAnalyticsMetric as metric } from '@/lib/analytics'
import { useAdvancedResource } from '@/hooks/useAdvancedResource'
import { AdvancedPanel, Empty, GeneratedAt, Pagination, TableRegion, tableClass } from '@/components/analytics/AdvancedShared'
import type { RiskFilter } from '@/types/advancedAnalytics'

const colors = { HIGH_RISK: 'bg-red-50 text-red-800', MODERATE_RISK: 'bg-amber-50 text-amber-900', ON_TRACK: 'bg-slate-100 text-slate-800' }

export function RiskStudentsPanel({ courseId }: { courseId: string }) {
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<RiskFilter>('ALL')
  const resource = useAdvancedResource(useCallback(signal => advancedAnalyticsClient.riskStudents(courseId, page, filter, signal), [courseId, page, filter]))
  const data = resource.data
  return <section id="workspace-risk" aria-label="Cảnh báo học viên" className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center gap-3">
      <label htmlFor="risk-level" className="text-sm font-semibold">Mức cảnh báo</label>
      <select id="risk-level" data-testid="risk-level-filter" value={filter} className="max-w-full rounded-md border bg-white px-3 py-2 text-sm" onChange={e => { setFilter(e.target.value as RiskFilter); setPage(1) }}>
        {(Object.keys(riskLabels) as RiskFilter[]).map(value => <option key={value} value={value}>{riskLabels[value]}</option>)}
      </select>
    </div>
    <AdvancedPanel title="Cảnh báo học viên" {...resource}>
      {data && <>
        <p className="mb-4 text-sm text-slate-600">Chỉ học viên đang học. Cảnh báo hỗ trợ giảng viên quan sát; thiếu bài nộp quiz không có nghĩa là 0 điểm hoặc an toàn. Không tự đưa ra quyết định học vụ.</p>
        <div data-testid="risk-summary" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Đang học', data.summary.activeStudents], ['Cảnh báo cao', data.summary.highRisk],
            ['Cảnh báo vừa', data.summary.moderateRisk], ['Chưa có cảnh báo', data.summary.onTrack],
          ].map(([label, value]) => <div key={label} className="rounded-lg border p-3"><p className="text-sm text-slate-600">{label}</p><p className="text-2xl font-bold">{value}</p></div>)}
        </div>
        <p className="mb-3 text-xs text-slate-600">Tổng hợp toàn bộ học viên đang học, trước bộ lọc và phân trang. Điểm hiển thị làm tròn 2 chữ số; cảnh báo dùng giá trị trước làm tròn.</p>
        <TableRegion label="Bảng cảnh báo học viên"><table data-testid="risk-students-table" className={tableClass}>
          <caption className="sr-only">Cảnh báo theo luật do máy chủ đánh giá</caption>
          <thead><tr>{['Học viên / ghi danh (UTC)', 'Mức cảnh báo', 'Lý do', 'Mốc tiến độ video (UTC)', 'Điểm quiz trung bình', 'Tiến độ khóa học'].map(s => <th scope="col" key={s}>{s}</th>)}</tr></thead>
          <tbody>{data.items.map(s => <tr key={s.studentId} data-student-id={s.studentId}>
            <th scope="row">{s.name}<time dateTime={s.enrolledAt} className="block text-xs font-normal">{s.enrolledAt}</time></th>
            <td><span className={`inline-block rounded px-2 py-1 ${colors[s.riskLevel]}`}>{riskLabels[s.riskLevel]}</span></td>
            <td>{s.reasons.length ? <ul className="list-inside list-disc space-y-1">{s.reasons.map(reason => <li key={reason}>{reasonLabels[reason] ?? 'Lý do chưa được hỗ trợ'}</li>)}</ul> : 'Không có tiêu chí cảnh báo'}</td>
            <td><time dateTime={s.metrics.lastActivityAt}>{s.metrics.lastActivityAt}</time><span className="block text-xs">{s.metrics.daysInactive} ngày chưa cập nhật</span></td>
            <td>{s.metrics.averageQuizScore === null ? 'Chưa có bài nộp quiz' : metric(s.metrics.averageQuizScore, ' / 100')}<span className="block text-xs">{s.metrics.submittedQuizCount} quiz đã nộp</span></td>
            <td>{s.metrics.courseProgress.percent}% · {s.metrics.courseProgress.completedLessons} / {s.metrics.courseProgress.requiredLessons} bài bắt buộc</td>
          </tr>)}</tbody>
        </table></TableRegion>
        {data.items.length === 0 && <Empty>{data.summary.activeStudents === 0 ? 'Chưa có học viên đang học.' : data.total === 0 ? 'Không có học viên thuộc mức cảnh báo đã chọn.' : 'Trang hiện tại không có học viên. Hãy quay về trang trước.'}</Empty>}
        <p className="mt-3 text-xs text-slate-600">Mốc tiến độ video là lần cập nhật tiến độ video gần nhất, hoặc ngày ghi danh nếu chưa có; không phải lần phát cuối. Hoạt động quiz không đặt lại mốc này.</p>
        <Pagination label="cảnh báo" page={data.page} limit={data.limit} total={data.total} onPage={setPage} />
        <GeneratedAt value={data.generatedAt} />
      </>}
    </AdvancedPanel>
  </section>
}
