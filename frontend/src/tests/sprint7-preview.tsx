// Dev-only entry, never imported by the product. All requests terminate in this
// synthetic adapter; no backend/DB credentials or network calls are used.
import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { InstructorDashboard } from '@/pages/instructor/InstructorDashboard'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { overviewFixture, videosFixture, quizzesFixture, riskFixture, fixtureSource } from '@/tests/fixtures/sprint7'
import '@/index.css'

if (import.meta.env.DEV) {
  // Keep mock identity in memory; never overwrite a saved login.
  useAuthStore.persist.setOptions({ storage: undefined })
  useAuthStore.setState({ user: { id: 'mock-owner', name: 'Giảng viên mẫu', email: 'mock@example.invalid', role: 'instructor' }, token: null, refreshToken: null })
  let scenario = 'normal'
  api.defaults.adapter = async config => {
    await new Promise(resolve => setTimeout(resolve, config.url?.includes('/course-b/') ? 50 : 250))
    const url = config.url ?? ''
    if (scenario === 'disabled' && url.endsWith('/risk-students')) throw { response: { status: 503, data: { code: 'ADVANCED_ANALYTICS_DISABLED' } } }
    if (scenario === 'failure' && url.endsWith('/analytics/videos')) throw { response: { status: 500 } }
    const meta = { courseId: url.includes('/course-b/') ? 'course-b' : overviewFixture.courseId }
    let data: unknown
    if (url === '/courses') data = { items: [{ id: overviewFixture.courseId, title: 'Khóa học mẫu — Sprint 7', instructorId: 'mock-owner' }, { id: 'course-b', title: 'Khóa B — kiểm tra đổi khóa', instructorId: 'mock-owner' }], total: 2 }
    else if (url.endsWith('/analytics/overview')) {
      const overview = structuredClone(overviewFixture)
      if (scenario === 'empty') { overview.modules = []; overview.eligibleStudents = 0; overview.scoreHistogram.sampleCount = 0; overview.scoreHistogram.bins.forEach(b => { b.count = 0 }) }
      data = { ...overview, ...meta }
    } else if (url.endsWith('/analytics/videos')) data = { ...videosFixture, ...meta, ...(scenario === 'empty' ? { items: [], total: 0 } : {}) }
    else if (url.endsWith('/analytics/quizzes')) data = { ...quizzesFixture, ...meta, ...(scenario === 'empty' ? { items: [], total: 0 } : {}) }
    else if (url.endsWith('/risk-students')) {
      const items = scenario === 'empty' ? [] : riskFixture.items.filter(s => config.params.riskLevel === 'ALL' || config.params.riskLevel === s.riskLevel)
      data = { ...riskFixture, ...meta, items, total: items.length, ...(scenario === 'empty' ? { summary: { activeStudents: 0, highRisk: 0, moderateRisk: 0, onTrack: 0 } } : {}) }
    } else if (url.endsWith('/analytics')) data = { ...meta, totalStudents: scenario === 'empty' ? 0 : 3, submittedStudentQuizPairs: scenario === 'empty' ? 0 : 3, averageScore: scenario === 'empty' ? null : 66.67, passRate: scenario === 'empty' ? null : 66.67, completionRate: scenario === 'empty' ? null : 33.33, totalWatchTime: scenario === 'empty' ? null : 55,
      items: scenario === 'empty' ? [] : riskFixture.items.map(s => ({ studentId: s.studentId, name: s.name, courseProgress: s.metrics.courseProgress, submittedStudentQuizPairs: s.metrics.submittedQuizCount, averageScore: s.metrics.averageQuizScore, passRate: null })), page: 1, limit: 20, total: scenario === 'empty' ? 0 : 3 }
    else throw new Error('Unmocked preview request')
    return { data, status: 200, statusText: 'OK', headers: {}, config }
  }
  function Preview() {
    const [revision, setRevision] = useState(0)
    return <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <aside className="mx-auto mb-4 max-w-7xl space-y-2 rounded-lg border border-amber-400 bg-amber-50 p-4 text-sm">
        <p className="font-bold">DỮ LIỆU MÔ PHỎNG — KHÔNG PHẢI API THẬT</p><p className="break-words">{fixtureSource}</p>
        <label>Kịch bản UI <select className="ml-2 rounded border p-2" value={scenario} onChange={e => { scenario = e.target.value; setRevision(r => r + 1) }}>
          <option value="normal">Bình thường</option><option value="empty">Rỗng</option><option value="failure">Video lỗi 500</option><option value="disabled">Risk tắt 503</option>
        </select></label>
      </aside>
      <InstructorDashboard key={revision} />
    </main>
  }
  createRoot(document.getElementById('root')!).render(<Preview />)
}
