const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { hashPassword } = require('../services/password.service');
const { createApp } = require('../index');

const accessToken = 'access-token';
const user = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Test User',
  email: 'test@example.com',
  role: 'student',
  status: 'active'
};

async function request(server, method, path, body, token, rawBody = false) {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body:
      body === undefined
        ? undefined
        : rawBody
          ? body
          : JSON.stringify(body)
  });
  return {
    status: response.status,
    body: await response.json(),
    requestId: response.headers.get('x-request-id')
  };
}

async function setup({ account = user, verifyAccessToken = null } = {}) {
  const passwordHash = await hashPassword('password123');
  const db = {
    async query(sql, values) {
      if (sql.includes('INSERT INTO users')) {
        return {
          rowCount: 1,
          rows: [{ ...account, email: values[1] }]
        };
      }
      if (sql.includes('password_hash')) {
        return { rowCount: 1, rows: [{ ...account, password_hash: passwordHash }] };
      }
      return { rowCount: 1, rows: [account] };
    }
  };
  const tokenService = {
    issueTokenPair: () => ({ accessToken, refreshToken: 'refresh-token' }),
    verifyAccessToken: verifyAccessToken || ((token) => {
      if (token !== accessToken) {
        const error = new Error('Token không hợp lệ.');
        error.code = 'INVALID_TOKEN';
        throw error;
      }
      return { sub: account.id, role: account.role };
    })
  };
  const server = createServer(createApp({ db, tokenService }));
  await new Promise((resolve) => server.listen(0, resolve));
  return server;
}

test('register normalizes email and returns a public user', async (t) => {
  const server = await setup();
  t.after(() => server.close());

  const response = await request(server, 'POST', '/api/v1/auth/register', {
    name: user.name,
    email: ' TEST@EXAMPLE.COM ',
    password: 'password123'
  });

  assert.equal(response.status, 201);
  assert.deepEqual(response.body.user, {
    id: user.id,
    name: user.name,
    email: 'test@example.com',
    role: user.role
  });
  assert.equal(JSON.stringify(response.body).includes('password'), false);
});

test('login issues tokens and me returns the user directly', async (t) => {
  const server = await setup();
  t.after(() => server.close());

  const login = await request(server, 'POST', '/api/v1/auth/login', {
    email: ' TEST@EXAMPLE.COM ',
    password: 'password123'
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.accessToken, accessToken);

  const me = await request(server, 'GET', '/api/v1/auth/me', undefined, accessToken);
  assert.equal(me.status, 200);
  assert.deepEqual(me.body, {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  });
});

test('auth router requires a bearer token', async (t) => {
  const server = await setup();
  t.after(() => server.close());

  const response = await request(server, 'GET', '/api/v1/auth/me');
  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'AUTH_REQUIRED');
  assert.ok(response.body.requestId);
});

test('malformed JSON returns a stable 400 error with a request ID', async (t) => {
  const server = await setup();
  t.after(() => server.close());

  const response = await request(
    server,
    'POST',
    '/api/v1/auth/login',
    '{"email":',
    undefined,
    true
  );

  assert.equal(response.status, 400);
  assert.equal(response.body.code, 'INVALID_JSON');
  assert.match(response.body.message, /JSON/);
  assert.ok(response.body.requestId);
  assert.equal(response.requestId, response.body.requestId);
});

test('payloads over 32kb return a stable 413 error with a request ID', async (t) => {
  const server = await setup();
  t.after(() => server.close());

  const response = await request(
    server,
    'POST',
    '/api/v1/auth/login',
    JSON.stringify({ email: 'test@example.com', password: 'a'.repeat(33 * 1024) }),
    undefined,
    true
  );

  assert.equal(response.status, 413);
  assert.equal(response.body.code, 'PAYLOAD_TOO_LARGE');
  assert.ok(response.body.requestId);
  assert.equal(response.requestId, response.body.requestId);
});

test('invalid and expired access tokens return 401 without internal details', async (t) => {
  const server = await setup({
    verifyAccessToken: (token) => {
      const error = new Error(
        token === 'expired-token' ? 'jwt expired at 2026-01-01' : 'jwt malformed'
      );
      error.code = token === 'expired-token' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
      throw error;
    }
  });
  t.after(() => server.close());

  const invalid = await request(server, 'GET', '/api/v1/auth/me', undefined, 'invalid-token');
  const expired = await request(server, 'GET', '/api/v1/auth/me', undefined, 'expired-token');

  assert.equal(invalid.status, 401);
  assert.equal(invalid.body.code, 'INVALID_TOKEN');
  assert.equal(expired.status, 401);
  assert.equal(expired.body.code, 'TOKEN_EXPIRED');
  assert.equal(expired.body.message.includes('2026-01-01'), false);
});

test('incorrect login password returns 401', async (t) => {
  const server = await setup();
  t.after(() => server.close());

  const response = await request(server, 'POST', '/api/v1/auth/login', {
    email: user.email,
    password: 'incorrect-password'
  });

  assert.equal(response.status, 401);
  assert.equal(response.body.code, 'AUTH_INVALID_CREDENTIALS');
  assert.ok(response.body.requestId);
});

test('suspended users are rejected at login', async (t) => {
  const server = await setup({
    account: { ...user, status: 'suspended' }
  });
  t.after(() => server.close());

  const response = await request(server, 'POST', '/api/v1/auth/login', {
    email: user.email,
    password: 'password123'
  });

  assert.equal(response.status, 403);
  assert.equal(response.body.code, 'AUTH_ACCOUNT_SUSPENDED');
  assert.ok(response.body.requestId);
});
