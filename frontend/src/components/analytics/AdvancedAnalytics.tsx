import { AdvancedOverviewPanel } from '@/components/analytics/AdvancedOverviewPanel'
import { VideoAnalyticsPanel } from '@/components/analytics/VideoAnalyticsPanel'
import { QuizAnalyticsPanel } from '@/components/analytics/QuizAnalyticsPanel'
import { RiskStudentsPanel } from '@/components/analytics/RiskStudentsPanel'
import { AdvancedPanelBoundary } from '@/components/analytics/AdvancedShared'

export function AdvancedAnalytics({ courseId }: { courseId: string }) {
  return <div className="min-w-0 space-y-6" data-testid="advanced-analytics">
    <AdvancedPanelBoundary key={`overview-${courseId}`}><AdvancedOverviewPanel courseId={courseId} /></AdvancedPanelBoundary>
    <AdvancedPanelBoundary key={`videos-${courseId}`}><VideoAnalyticsPanel courseId={courseId} /></AdvancedPanelBoundary>
    <AdvancedPanelBoundary key={`quizzes-${courseId}`}><QuizAnalyticsPanel courseId={courseId} /></AdvancedPanelBoundary>
    <AdvancedPanelBoundary key={`risk-${courseId}`}><RiskStudentsPanel courseId={courseId} /></AdvancedPanelBoundary>
  </div>
}
