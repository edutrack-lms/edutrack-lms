// Bounded transport smoke only: 10 VUs, one iteration, never NFR-05 evidence.
// Official workload.js options, steady metrics and thresholds remain unchanged.
import http from 'k6/http';
import exec from 'k6/execution';
import { check, sleep } from 'k6';

const base = (__ENV.BASE_URL || '').replace(/\/$/, '');
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw new Error('LOOPBACK_SMOKE_SUT_REQUIRED');
const fixture = JSON.parse(open(__ENV.PRIVATE_FIXTURE));
if (!/^s7_tu_[a-z0-9_]{1,25}$/.test(fixture.schema || '') || fixture.accounts?.length !== 1000)
  throw new Error('PRIVATE_SYNTHETIC_FIXTURE_REQUIRED');
export const options = {
  scenarios: { transport_smoke: { executor: 'per-vu-iterations', vus: 10, iterations: 1, maxDuration: '100s', gracefulStop: '5s' } },
  thresholds: { http_req_failed: ['rate==0'], checks: ['rate==1'] },
};
function parse(response) { try { return response.json(); } catch { return null; } }
function login(account) {
    const response = http.post(base + '/api/v1/auth/login', JSON.stringify({ email: account.email, password: account.password }),
      { redirects: 0, timeout: '10s', headers: { 'Content-Type': 'application/json' }, tags: { name: 'smoke_login' } });
    const body = parse(response);
    if (response.status !== 200 || body?.user?.id !== account.id || typeof body.accessToken !== 'string')
      exec.test.abort('SMOKE_LOGIN_FAILED');
    return body.accessToken;
}
export function teardown() { sleep(35); }
export default function() {
  while (Date.now() < 1796238061763) sleep(0.1);
  if (exec.vu.idInTest > 10) exec.test.abort('SMOKE_VU_LIMIT');
  // Tokens stay inside each VU; never return them through setup_data/summary export.
  const account = { ...fixture.accounts[exec.vu.idInTest - 1] };
  account.token = login(account);
  delete account.password;
  const course = account.courses[0];
  const params = name => ({ redirects: 0, timeout: '10s', tags: { name },
    headers: { Authorization: `Bearer ${account.token}`, 'Content-Type': 'application/json' } });
  function request(name, method, route, body, shape) {
    const response = http.request(method, base + '/api/v1' + route, body ? JSON.stringify(body) : null, params(name));
    const parsed = parse(response);
    check(response, { [name]: () => response.status >= 200 && response.status < 300 && shape(parsed) });
    sleep(3);
    return parsed;
  }
  if (account.role === 'instructor') {
    for (const endpoint of ['analytics', 'analytics/overview', 'analytics/videos', 'analytics/quizzes', 'risk-students'])
      request('smoke_' + endpoint.replaceAll('/', '_'), 'GET', `/courses/${course.id}/${endpoint}`, null,
        body => body?.courseId === course.id && (endpoint === 'analytics/overview' ? Array.isArray(body.modules) : Array.isArray(body.items)));
    return;
  }
  request('smoke_my_courses', 'GET', '/me/courses', null, body => Array.isArray(body?.items));
  request('smoke_course_detail', 'GET', `/courses/${course.id}`, null, body => body?.id === course.id && body.isEnrolled === true);
  const sessionId = 'xxxxxxxx-xxxx-4xxx-axxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
  const route = `/lessons/${course.lessonId}/watch-sessions`;
  const started = request('smoke_watch_start', 'POST', route, { sessionId }, body => body?.sessionId === sessionId);
  if (!started?.sessionId) return;
  const acknowledged = Date.now();
  request('smoke_progress', 'POST', `/lessons/${course.lessonId}/progress`, { watchedSeconds: 3 },
    body => Number.isFinite(body?.percent) && typeof body.completed === 'boolean');
  const counter = Math.min(course.duration, Math.floor((Date.now() - acknowledged) / 10) / 100);
  const update = { sessionWatchSeconds: counter, currentTime: Math.floor(counter), ended: true };
  const first = request('smoke_watch_update', 'PUT', `${route}/${sessionId}`, update,
    body => body?.sessionId === sessionId && body.sessionWatchSeconds === counter);
  request('smoke_watch_retry', 'PUT', `${route}/${sessionId}`, update,
    body => body?.sessionId === sessionId && body.sessionWatchSeconds === first?.sessionWatchSeconds);
}
