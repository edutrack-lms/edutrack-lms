import { useCallback, useState } from 'react'
import { advancedAnalyticsClient } from '@/lib/advancedAnalytics'
import { formatAnalyticsMetric as metric } from '@/lib/analytics'
import { useAdvancedResource } from '@/hooks/useAdvancedResource'
import { AdvancedPanel, Empty, GeneratedAt, Pagination, TableRegion, tableClass } from '@/components/analytics/AdvancedShared'

export function QuizAnalyticsPanel({ courseId }: { courseId: string }) {
  const [page, setPage] = useState(1)
  const resource = useAdvancedResource(useCallback(signal => advancedAnalyticsClient.quizzes(courseId, page, signal), [courseId, page]))
  const data = resource.data
  return <AdvancedPanel title="Phân tích quiz" {...resource}>
    {data && <>
      <p className="mb-3 text-sm text-slate-600">Điểm trung bình dùng điểm cao nhất đã lưu mỗi học viên. Tỷ lệ đạt dùng điểm thực trước làm tròn ≥60% trên học viên đã nộp. Câu khó nhất tính mọi lượt nộp, gồm cả câu bỏ trống.</p>
      <TableRegion label="Bảng phân tích quiz"><table data-testid="analytics-quiz-table" className={tableClass}>
        <caption className="sr-only">Kết quả quiz toàn khóa theo từng bài</caption>
        <thead><tr>{['Quiz', 'Học viên bắt đầu / đủ điều kiện', 'Học viên đã nộp / lượt nộp', 'Điểm trung bình / 100', 'Tỷ lệ đạt', 'Tỷ lệ bắt đầu', 'Câu khó nhất'].map(s => <th scope="col" key={s}>{s}</th>)}</tr></thead>
        <tbody>{data.items.map(q => <tr key={q.quizId} data-quiz-id={q.quizId}>
          <th scope="row">{q.title}</th><td>{q.attemptedStudents} / {q.eligibleStudents}</td><td>{q.submittedStudents} học viên / {q.submittedAttempts} lượt</td>
          <td>{metric(q.averageScore, ' / 100')}</td><td>{metric(q.passRate, '%')}</td><td>{metric(q.attemptRate, '%')}</td>
          <td>{q.hardestQuestion ? <><span>Câu (thứ tự {q.hardestQuestion.orderIndex}) · {q.hardestQuestion.successRate}% đúng</span><span className="block text-xs">{q.hardestQuestion.correctAttempts} / {q.hardestQuestion.submittedAttempts} lượt</span></> : 'Chưa có dữ liệu câu hỏi'}</td>
        </tr>)}</tbody>
      </table></TableRegion>
      {data.items.length === 0 && <Empty>{data.total === 0 ? 'Khóa học chưa có quiz.' : 'Trang hiện tại không có quiz. Hãy quay về trang trước.'}</Empty>}
      <Pagination label="quiz" page={data.page} limit={data.limit} total={data.total} onPage={setPage} />
      <GeneratedAt value={data.generatedAt} />
    </>}
  </AdvancedPanel>
}
