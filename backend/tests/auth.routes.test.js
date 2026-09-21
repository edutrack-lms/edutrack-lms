const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { hashPassword } = require('../services/password.service');
const { createAuthRouter } = require('../routes/auth.routes');
const { createApp } = require('../index');

const accessToken = 'access-token';
const user = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Test User',
  email: 'test@example.com',
  role: 'student',
  status: 'active'
};

async function request(server, method, path, body, token) {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

async function setup() {
  const passwordHash = await hashPassword('password123');
  const db = {
    async query(sql, values) {
      if (sql.includes('INSERT INTO users')) {
        return {
          rowCount: 1,
          rows: [{ ...user, email: values[1] }]
        };
      }
      if (sql.includes('password_hash')) {
        return { rowCount: 1, rows: [{ ...user, password_hash: passwordHash }] };
      }
      return { rowCount: 1, rows: [user] };
    }
  };
  const tokenService = {
    issueTokenPair: () => ({ accessToken, refreshToken: 'refresh-token' }),
    verifyAccessToken: (token) => {
      if (token !== accessToken) {
        const error = new Error('Token không hợp lệ.');
        error.code = 'INVALID_TOKEN';
        throw error;
      }
      return { sub: user.id, role: user.role };
    }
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
