'use strict';
const assert=require('node:assert/strict');
// All pre-existing audit rows must survive byte-for-byte; only this drill's two
// status transitions may be appended. A populated history is valid baseline.
function verifyAuditDelta(before,after,{courseId,actorId}){
 const index=rows=>{const m=new Map();for(const row of rows){assert.ok(row.id && !m.has(row.id),'DUPLICATE_AUDIT_ID');m.set(row.id,row);}return m;};
 const old=index(before),current=index(after);
 for(const [id,row]of old)assert.deepEqual(current.get(id),row,'EXISTING_AUDIT_ROW_CHANGED');
 const added=after.filter(row=>!old.has(row.id));
 assert.deepEqual(added.map(row=>row.action),['course.unpublished','course.published'],'UNEXPECTED_AUDIT_DELTA');
 for(const row of added){assert.equal(row.resource_id,courseId);assert.equal(row.actor_id,actorId);}
 assert.equal(after.length,before.length+2);
 return added;
}
module.exports={verifyAuditDelta};
