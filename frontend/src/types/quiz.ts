export interface QuizOptionInput {
  text: string
  isCorrect: boolean
}

export interface QuizQuestionInput {
  text: string
  type: 'single' | 'multiple'
  points: number
  options: QuizOptionInput[]
}

export interface QuizDefinitionInput {
  title: string
  maxAttempts: number
  questions: QuizQuestionInput[]
}

export interface QuizOption {
  id: string
  text: string
  isCorrect?: boolean // Chỉ trả về cho instructor/admin hoặc khi sinh viên đã mở đáp án (answersRevealed)
}

export interface QuizQuestion {
  id: string
  text: string
  type: 'single' | 'multiple'
  points: number
  orderIndex: number
  options: QuizOption[]
}

export interface QuizDefinition {
  id: string
  lessonId: string
  title: string
  maxAttempts: number
  status: 'draft' | 'published'
  questions: QuizQuestion[]
}

export interface QuizAnswerInput {
  questionId: string
  selectedOptionIds: string[]
}

export interface QuizSubmitInput {
  answers: QuizAnswerInput[]
}

export interface QuizAttempt {
  id: string
  quizId: string
  attemptNo: number
  status: 'in_progress' | 'submitted'
  score: number | null
  submittedAt: string | null
}

export interface QuizAnswerResult {
  questionId: string
  selectedOptionIds: string[]
  awardedPoints?: number
}

export interface QuizResult extends QuizAttempt {
  passed: boolean | null // Quan trọng: Đạt khi passed === true, không tự suy từ score >= 60!
  answersRevealed: boolean
  questions: QuizQuestion[]
  answers: QuizAnswerResult[]
}

export interface QuizAttemptPage {
  items: QuizAttempt[]
  page: number
  limit: number
  total: number
}

export interface CourseProgressSummary {
  requiredLessons: number
  completedLessons: number
  percent: number
  completed: boolean
}

export interface LatestQuizResult {
  submissionId: string
  quizId: string
  score: number
  submittedAt: string
}

export interface MyCourse {
  id: string
  title: string
  enrollmentStatus: 'active' | 'completed'
  courseProgress: CourseProgressSummary
  latestQuizResult: LatestQuizResult | null
}

export interface MyCoursePage {
  items: MyCourse[]
  page: number
  limit: number
  total: number
}

export interface StudentAnalytics {
  studentId: string
  name: string
  courseProgress: CourseProgressSummary
  submittedStudentQuizPairs: number
  averageScore: number | null
  passRate: number | null
}

export interface CourseAnalytics {
  courseId: string
  totalStudents: number
  submittedStudentQuizPairs: number
  averageScore: number | null
  passRate: number | null
  // Sprint 6 contract #139; optional while the backend rollout is pending.
  completionRate?: number | null
  // Recorded playing time in seconds; excludes legacy sessions without counters.
  totalWatchTime?: number | null
  items: StudentAnalytics[]
  page: number
  limit: number
  total: number
}
