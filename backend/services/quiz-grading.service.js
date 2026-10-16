const PASS_PERCENT = 60;

function hasPassed(earned, total) {
    return total > 0 && earned * 100 >= total * PASS_PERCENT;
}

// The caller aliases submissions as s. Read immutable awarded points and the
// locked quiz weights, never the rounded display score. NUMERIC arithmetic also
// preserves fractional awarded points in legacy submissions without a migration.
const submissionPassedSql = `COALESCE(s.status='submitted' AND
    (SELECT COALESCE(sum(grade_answer.awarded_points),0)
     FROM answers grade_answer WHERE grade_answer.submission_id=s.id) * 100 >=
    (SELECT NULLIF(sum(grade_question.points),0)
     FROM questions grade_question WHERE grade_question.quiz_id=s.quiz_id) * ${PASS_PERCENT}, false)`;

module.exports = { hasPassed, submissionPassedSql };
