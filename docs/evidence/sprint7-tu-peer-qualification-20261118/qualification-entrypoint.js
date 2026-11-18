// Qualification only: bounded 10 VUs; no official NFR steady metrics or result.
import transportSmoke from '/scripts/smoke.js';
export const options = {
  scenarios: { qualification: { executor: 'constant-vus', vus: 10, duration: '30s', gracefulStop: '10s' } },
  thresholds: { http_req_failed: ['rate==0'], checks: ['rate==1'] },
};
export default transportSmoke;
