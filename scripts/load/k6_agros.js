// k6 Load Test for Agros Production API (run against a staging/preview deployment):
//   k6 run -e BASE_URL=https://your-preview.vercel.app scripts/load/k6_agros.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 100 },
    { duration: '1m', target: 500 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<250'],
  },
};

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:4173';

export default function () {
  const h = http.get(`${BASE}/api/health`);
  check(h, { 'health 200': (r) => r.status === 200 });

  const lots = http.get(`${BASE}/api/market?op=lots&district=rajshahi&limit=30`);
  check(lots, { 'lots 200 or 503-demo': (r) => r.status === 200 || r.status === 503 });

  const profs = http.get(`${BASE}/api/users?op=profiles&district=dhaka&limit=30`);
  check(profs, { 'profiles 200 or 503-demo': (r) => r.status === 200 || r.status === 503 });

  sleep(0.5);
}
