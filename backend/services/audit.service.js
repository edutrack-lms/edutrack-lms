// Only explicit, non-sensitive identifiers reach SQL. No request body, token,
// URL, arbitrary details or client-supplied actor is accepted here.
async function recordCourseAudit(client, actorId, action, courseId) {
    if (!['course.deleted', 'course.published', 'course.unpublished'].includes(action))
        throw new Error('Unsupported course audit action');
    await client.query(`INSERT INTO audit_logs(actor_id,action,resource_type,resource_id)
        VALUES($1,$2,'course',$3)`, [actorId, action, courseId]);
}
module.exports = { recordCourseAudit };
