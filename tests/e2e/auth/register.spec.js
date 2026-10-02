import { test, expect } from '@playwright/test';
import { getDbClient, resetUsersTable } from '../helpers/db.js';
import { assertErrorShape } from '../helpers/assertions.js';

const API = '/api/v1/auth/register';
let db;

test.beforeAll(async () => {
  db = await getDbClient();
});

test.afterAll(async () => {
  await db?.end();
});

test.beforeEach(async () => {
  await resetUsersTable(db);
});

function extractUser(body) {
  // ADAPT: nếu response luôn bọc trong { user: {...} }, bỏ phần `?? body`
  return body.user ?? body;
}

test('đăng ký hợp lệ → 201', async ({ request }) => {
  const res = await request.post(API, {
    data: { name: 'Nguyen Van A', email: 'a@example.com', password: 'password123' },
  });
  expect(res.status()).toBe(201);
});

test('thiếu name → 400 { code, message, requestId }', async ({ request }) => {
  const res = await request.post(API, { data: { email: 'b@example.com', password: 'password123' } });
  await assertErrorShape(res, 400);
});

test('email sai format → 400 { code, message, requestId }', async ({ request }) => {
  const res = await request.post(API, { data: { name: 'B', email: 'not-an-email', password: 'password123' } });
  await assertErrorShape(res, 400);
});

test('password dưới 8 ký tự → 400 { code, message, requestId }', async ({ request }) => {
  const res = await request.post(API, { data: { name: 'C', email: 'c@example.com', password: '1234567' } });
  await assertErrorShape(res, 400);
});

test('email trùng → 409 { code, message, requestId }', async ({ request }) => {
  const payload = { name: 'D', email: 'dup@example.com', password: 'password123' };
  const first = await request.post(API, { data: payload });
  expect(first.status()).toBe(201);
  const second = await request.post(API, { data: payload });
  await assertErrorShape(second, 409);
});

test('email trùng sau khi normalize (trim + lowercase) vẫn → 409', async ({ request }) => {
  await request.post(API, { data: { name: 'E', email: 'norm@example.com', password: 'password123' } });
  const res = await request.post(API, {
    data: { name: 'E2', email: '  NORM@Example.com  ', password: 'password123' },
  });
  await assertErrorShape(res, 409);
});

test('request truyền role: "admin" vẫn tạo student', async ({ request }) => {
  const res = await request.post(API, {
    data: { name: 'F', email: 'f@example.com', password: 'password123', role: 'admin' },
  });
  expect(res.status()).toBe(201);
  const user = extractUser(await res.json());
  expect(user.role).toBe('student');
});

test('response không chứa password/hash', async ({ request }) => {
  const res = await request.post(API, { data: { name: 'G', email: 'g@example.com', password: 'password123' } });
  const user = extractUser(await res.json());
  expect(user.password).toBeUndefined();
  expect(user.passwordHash).toBeUndefined();
  expect(user.password_hash).toBeUndefined();
});