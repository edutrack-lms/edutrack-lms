// Local isolated SUT only. No credentials or bearer tokens belong in Git/output.
import http from 'k6/http';
import exec from 'k6/execution';
import encoding from 'k6/encoding';
import { SharedArray } from 'k6/data';
import { sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';

const keys = ['my_courses','course_progress_read','progress_write','watch_start','watch_update',
  'analytics_basic','analytics_overview','analytics_videos','analytics_quizzes','risk_students'];
const latency = Object.fromEntries(keys.map(k => [k, new Trend(`s7_${k}`, true)]));
const samples = Object.fromEntries([...keys,'workload'].map(k=>[k,new Counter(`s7_samples_${k}`)]));
const all = new Trend('s7_workload', true);
const failures = new Rate('s7_failures'), checks = new Rate('s7_checks');
const seen = new Counter('s7_steady_identities');
const vus = Number(__ENV.VUS || 100);
if (![100,1000].includes(vus)) throw new Error('Use exactly VUS=100 or VUS=1000; this is not a smoke configuration.');
const base = (__ENV.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/,'');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) throw new Error('LOCAL_ISOLATED_SUT_REQUIRED');
// Parse once in the SharedArray callback, never once per VU. Each VU reads
// only its account; setup returns tokens, not a copy of every course/account.
const fixtureAccounts = new SharedArray('s7-synthetic-accounts', () => {
  const fixture = JSON.parse(open(__ENV.PRIVATE_FIXTURE));
  if (!/^s7_tu_/.test(fixture.schema || '') || fixture.accounts.length !== 1000) throw new Error('PRIVATE_TEST_FIXTURE_REQUIRED');
  return fixture.accounts;
});
export const options = {
  scenarios: { users: { executor:'constant-vus', vus, duration:'390s', gracefulStop:'30s' } },
  setupTimeout:'15m', batch:10, batchPerHost:10,
  summaryTrendStats:['avg','min','med','max','p(95)'],
  thresholds: {
    s7_failures:['rate<0.01'], s7_checks:['rate>=0.99'],
    s7_steady_identities:[`count>=${vus}`],
    ...Object.fromEntries(keys.map(k => [`s7_samples_${k}`,['count>0']]))
  }
};
const params = (key, token) => ({ redirects:0, timeout:'30s', tags:{name:key},
  headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`} });
const parse = r => { try { return r.json(); } catch (_) { return null; } };
function valid(key,b,account,course) {
  if (!b || typeof b !== 'object') return false;
  if (key === 'my_courses') return Array.isArray(b.items) && b.items.every(x => x.courseId || x.id);
  if (key === 'course_progress_read') return b.id === course.id && b.isEnrolled === true &&
    Array.isArray(b.modules) && b.modules.some(m => m.lessons?.some(l => l.id === course.lessonId && l.progress));
  if (key === 'progress_write') return Number.isFinite(b.percent) && typeof b.completed === 'boolean';
  if (key.startsWith('watch_')) return typeof b.sessionId === 'string' && Number.isFinite(b.sessionWatchSeconds);
  // These are transport/shape checks, not independent KPI expected comparisons.
  if (key === 'analytics_basic') return b.courseId === course.id && Array.isArray(b.items) && Number.isFinite(b.totalStudents);
  if (b.courseId !== course.id || !Number.isFinite(Date.parse(b.generatedAt))) return false;
  if (key === 'analytics_overview') return Array.isArray(b.modules) && b.scoreHistogram?.bins?.length === 5;
  return Array.isArray(b.items) && b.page === 1 && b.limit === 20 && Number.isInteger(b.total) &&
    (key !== 'risk_students' || b.summary && typeof b.summary === 'object');
}
function login(account) {
  const response = http.post(`${base}/api/v1/auth/login`,JSON.stringify({email:account.email,password:account.password}),
    {redirects:0,timeout:'30s',tags:{name:'setup_login'},headers:{'Content-Type':'application/json'}});
  const body = parse(response);
  if (response.status !== 200 || body?.user?.id !== account.id || typeof body.accessToken !== 'string') exec.test.abort('INVALID_SETUP_LOGIN');
  return body.accessToken;
}
const routes = [
  ['analytics_basic','analytics'], ['analytics_overview','analytics/overview'],
  ['analytics_videos','analytics/videos?page=1&limit=20'],
  ['analytics_quizzes','analytics/quizzes?page=1&limit=20'],
  ['risk_students','risk-students?page=1&limit=20&riskLevel=ALL']
];
export function setup() {
  const accounts = Array.from({length:vus}, (_, i) => ({...fixtureAccounts[i]}));
  const teacher = accounts.find(a => a.role === 'instructor');
  teacher.token = login(teacher);
  for (const [key,route] of routes) {
    const course = teacher.courses[0];
    const r = http.get(`${base}/api/v1/courses/${course.id}/${route}`,params(`setup_${key}`,teacher.token));
    if (r.status === 404) exec.test.abort('BLOCKED_API_NOT_IMPLEMENTED');
    if (r.status === 503 && parse(r)?.code === 'ADVANCED_ANALYTICS_DISABLED') exec.test.abort('BLOCKED_ADVANCED_ANALYTICS_DISABLED');
    if (r.status !== 200 || !valid(key,parse(r),teacher,course)) exec.test.abort('INVALID_SETUP_API_CONTRACT');
  }
  for (const account of accounts) if (!account.token) account.token = login(account);
  for (const account of accounts) {
    let exp;
    try { exp = JSON.parse(encoding.b64decode(account.token.split('.')[1],'rawurl','s')).exp; } catch (_) { exec.test.abort('INVALID_TOKEN_FORMAT'); }
    if (!Number.isFinite(exp) || exp*1000 - Date.now() < 450000) exec.test.abort('INVALID_TOKEN_LIFETIME');
    delete account.password;
  }
  return {tokens:accounts.map(account => account.token)};
}
let marked = false;
function request(key, method, route, body, account, course) {
  const r = http.request(method,`${base}/api/v1${route}`,body ? JSON.stringify(body) : null, params(key,account.token));
  const b = parse(r), ok = r.status >= 200 && r.status < 300 && valid(key,b,account,course);
  const elapsed = Date.now() - exec.scenario.startTime;
  if (elapsed >= 60000 && elapsed < 360000) {
    latency[key].add(r.timings.duration); all.add(r.timings.duration);
    samples[key].add(1); samples.workload.add(1);
    failures.add(r.status < 200 || r.status >= 300); checks.add(Boolean(ok));
    if (!marked) { seen.add(1); marked = true; }
  }
  sleep(3);
  return ok ? b : null;
}
function sessionId() {
  return 'xxxxxxxx-xxxx-4xxx-axxx-xxxxxxxxxxxx'.replace(/x/g,()=>Math.floor(Math.random()*16).toString(16));
}
export default function(data) {
  const account = {...fixtureAccounts[exec.vu.idInTest-1], token:data.tokens[exec.vu.idInTest-1]};
  delete account.password;
  const course = account.courses[exec.vu.iterationInScenario % account.courses.length];
  if (account.role === 'instructor') {
    for (const [key,route] of routes) request(key,'GET',`/courses/${course.id}/${route}`,null,account,course);
    return;
  }
  request('my_courses','GET','/me/courses',null,account,course);
  request('course_progress_read','GET',`/courses/${course.id}`,null,account,course);
  const id = sessionId(), route = `/lessons/${course.lessonId}/watch-sessions`;
  const started = request('watch_start','POST',route,{sessionId:id},account,course);
  if (!started) return;
  // request() already slept 3s after the start acknowledgement; intentionally
  // undercount that interval. Never infer watch time from media position.
  const ack = Date.now();
  request('progress_write','POST',`/lessons/${course.lessonId}/progress`,{watchedSeconds:3},account,course);
  const counter = Math.min(course.duration, Math.floor((Date.now()-ack)/10)/100);
  const update = {sessionWatchSeconds:counter,currentTime:Math.floor(counter),ended:true};
  request('watch_update','PUT',`${route}/${id}`,update,account,course);
  request('watch_update','PUT',`${route}/${id}`,update,account,course); // Idempotent retry, unchanged MAX counter.
}
