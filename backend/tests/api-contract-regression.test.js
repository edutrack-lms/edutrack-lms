const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../index');

async function serve(t, query) {
  const server = createApp({ db: { query }, tokenService: {
    verifyAccessToken() { throw new Error('public catalog must not authenticate'); }
  } }).listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(() => new Promise(resolve => {
    server.closeAllConnections();
    server.close(resolve);
  }));
  return async (search = '') => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/courses${search}`);
    return { status: response.status, body: await response.json(), requestId: response.headers.get('x-request-id') };
  };
}

test('catalog rejects malformed, repeated and unsafe pagination before any database query', async (t) => {
  let queries = 0;
  const request = await serve(t, async () => { queries++; throw new Error('validation must run first'); });
  for (const search of [
    '?page=1junk', '?page=1.5', '?page=1e2', '?page=%201', '?page=%2B1',
    '?page=', '?page=0', '?page=-1', '?page=1&page=2',
    '?page=9007199254740993', '?page=9007199254740991&limit=2',
    '?limit=2junk', '?limit=1.5', '?limit=', '?limit=0', '?limit=101',
    '?limit=2&limit=3', '?limit=9007199254740993'
  ]) {
    await t.test(search, async () => {
      const response = await request(search);
      assert.equal(response.status, 400);
      assert.equal(response.body.code, 'INVALID_REQUEST');
      assert.ok(response.body.requestId);
      assert.equal(response.requestId, response.body.requestId);
    });
  }
  assert.equal(queries, 0);
});

test('catalog preserves defaults, integer boundaries and category filter SQL parameters', async (t) => {
  const calls = [];
  const request = await serve(t, async (sql, values) => {
    calls.push({ sql, values });
    return { rows: sql.includes('COUNT(*)') ? [{ total: 0 }] : [] };
  });
  for (const [search, page, limit, values] of [
    ['', 1, 10, [10, 0]],
    ['?page=2&limit=100', 2, 100, [100, 100]],
    ['?page=001&limit=01', 1, 1, [1, 0]],
    ['?page=9007199254740991&limit=1', Number.MAX_SAFE_INTEGER, 1, [1, Number.MAX_SAFE_INTEGER - 1]],
    ['?page=2&limit=20&category=Backend', 2, 20, ['Backend', 20, 20]]
  ]) {
    await t.test(search || 'default', async () => {
      const response = await request(search);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body, { items: [], page, limit, total: 0 });
      assert.deepEqual(calls.at(-1).values, values);
      assert.deepEqual(calls.at(-2).values, search.includes('category=') ? ['Backend'] : []);
    });
  }
});

test('unexpected database and upstream 5xx details are normalized without losing request correlation', async (t) => {
  let injected;
  const request = await serve(t, async () => { throw injected; });
  for (const detail of [
    { code: '42P01' }, { code: '23505', status: 500 },
    { code: 'ECONNRESET', status: 502 }, { code: 'PRIVATE_DEPENDENCY', status: 503 }
  ]) {
    await t.test(JSON.stringify(detail), async () => {
      injected = Object.assign(new Error('private table/driver detail'), detail);
      const response = await request();
      assert.equal(response.status, detail.status || 500);
      assert.deepEqual(response.body, {
        code: 'INTERNAL_ERROR', message: 'Đã xảy ra lỗi máy chủ.', requestId: response.requestId
      });
      assert.ok(response.requestId);
      assert.equal(JSON.stringify(response.body).includes(detail.code), false);
      assert.equal(JSON.stringify(response.body).includes('private'), false);
    });
  }
});

test('known domain 4xx and intentional feature-disabled 503 keep their public codes', async (t) => {
  let injected;
  const request = await serve(t, async () => { throw injected; });
  for (const [status, code] of [
    [400, 'INVALID_UUID'], [401, 'AUTH_REQUIRED'], [403, 'ATTEMPTS_EXHAUSTED'],
    [404, 'NOT_FOUND'], [409, 'SUBMISSION_LOCKED'], [503, 'ADVANCED_ANALYTICS_DISABLED']
  ]) {
    await t.test(`${status} ${code}`, async () => {
      injected = Object.assign(new Error('domain message'), { status, code });
      const response = await request();
      assert.equal(response.status, status);
      assert.equal(response.body.code, code);
      assert.equal(response.body.requestId, response.requestId);
    });
  }
});
