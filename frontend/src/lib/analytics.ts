import type { StudentAnalytics } from '@/types/quiz'

export function formatAnalyticsMetric(
  value: number | null | undefined,
  unit = ''
) {
  return value == null ? 'Chưa có dữ liệu' : `${value}${unit}`
}

// Use the unfiltered API page only. Headline metrics must never be derived here.
export function progressDistribution(students: StudentAnalytics[]) {
  const buckets = [
    { label: '0%', count: 0 },
    { label: '>0–25%', count: 0 },
    { label: '>25–50%', count: 0 },
    { label: '>50–75%', count: 0 },
    { label: '>75–100%', count: 0 },
    { label: 'Chưa có dữ liệu', count: 0 }
  ]
  for (const student of students) {
    const percent = student.courseProgress?.percent
    const index =
      percent == null ||
      !Number.isFinite(percent) ||
      percent < 0 ||
      percent > 100
        ? 5
        : percent === 0
          ? 0
          : percent <= 25
            ? 1
            : percent <= 50
              ? 2
              : percent <= 75
                ? 3
                : 4
    buckets[index].count++
  }
  return buckets
}
