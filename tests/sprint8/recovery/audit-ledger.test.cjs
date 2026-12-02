const test=require('node:test'),assert=require('node:assert/strict');
const {verifyAuditDelta}=require('../../../scripts/recovery/audit-ledger.cjs');
const scope={courseId:'course',actorId:'owner'};
const history=Array.from({length:5},(_,i)=>({id:'old'+i,action:'course.published',actor_id:'other',resource_id:'other-course',metadata:{i}}));
const additions=[{id:'new1',action:'course.unpublished',actor_id:'owner',resource_id:'course'},{id:'new2',action:'course.published',actor_id:'owner',resource_id:'course'}];
for(const before of [[],history])test('accepts exactly two transitions with '+before.length+' historical rows',()=>assert.deepEqual(verifyAuditDelta(before,[...before,...additions],scope),additions));
const changed=structuredClone(history);changed[0].metadata.i=99;
for(const [name,after]of [
 ['changed historical row',[...changed,...additions]],
 ['deleted historical row',[...history.slice(1),...additions]],
 ['extra unrelated row',[...history,...additions,{id:'extra',action:'course.published'}]],
 ['wrong actor',[...history,{...additions[0],actor_id:'foreign'},additions[1]]],
 ['wrong course',[...history,{...additions[0],resource_id:'foreign'},additions[1]]],
 ['reversed transitions',[...history,...[...additions].reverse()]],
 ['duplicate identity',[...history,...additions,{...additions[1]}]],
])test('rejects '+name,()=>assert.throws(()=>verifyAuditDelta(history,after,scope)));
