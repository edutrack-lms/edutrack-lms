import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, resetUsersTable, insertUser, setUserStatus } from '../helpers/db.js';
import { assertErrorShape } from '../helpers/assertions.js';

const API = '/api/v1/auth/login';
const EXISTING_EMAIL = 'login@example.com';
const PASSWORD = 'password123';

let db;
let passwordHash;

test.beforeAll(async () => {
  db = await getDbClient();
  passwordHash = await bcrypt.hash(PASSWORD, 12); // theo contract: bcrypt cost 12
});

test.afterAll(async () => {
  await db?.end();
});

test.beforeEach(async () => {
  await resetUsersTable(db);
  await insertUser(db, { name: 'Login User', email: EXISTING_EMAIL, passwordHash, role: 'student', status: 'active' });
});

test('credential đúng → 200', async ({ request }) => {
  const res = await request.post(API, { data: { email: EXISTING_EMAIL, password: PASSWORD } });
  expect(res.status()).toBe(200);
});

test('response có access/refresh token', async ({ request }) => {
  const res = await request.post(API, { data: { email: EXISTING_EMAIL, password: PASSWORD } });
  const body = await res.json();
  expect(body.accessToken, 'thiếu accessToken (ADAPT tên field nếu backend dùng access_token)').toBeTruthy();
  expect(body.refreshToken, 'thiếu refreshToken (ADAPT tên field nếu backend dùng refresh_token)').toBeTruthy();
});

test('password sai → 401 { code, message, requestId }', async ({ request }) => {
  const res = await request.post(API, { data: { email: EXISTING_EMAIL, password: 'wrongpassword' } });
  await assertErrorShape(res, 401);
});

test('email không tồn tại → 401 { code, message, requestId }', async ({ request }) => {
  const res = await request.post(API, { data: { email: 'khongtontai@example.com', password: PASSWORD } });
  await assertErrorShape(res, 401);
});

test('user suspended → 403 { code, message, requestId }', async ({ request }) => {
  await setUserStatus(db, EXISTING_EMAIL, 'suspended');
  const res = await request.post(API, { data: { email: EXISTING_EMAIL, password: PASSWORD } });
  await assertErrorShape(res, 403); // ADAPT status nếu team thống nhất mã khác (vd. 403)
});

test('response không chứa password/hash', async ({ request }) => {
  const res = await request.post(API, { data: { email: EXISTING_EMAIL, password: PASSWORD } });
  const body = await res.json();
  expect(body.password).toBeUndefined();
  expect(body.passwordHash).toBeUndefined();
  expect(body.user?.password).toBeUndefined();
  expect(body.user?.passwordHash).toBeUndefined();
});

test('không phân biệt "email không tồn tại" và "password sai" qua code/message', async ({ request }) => {
  const resWrongPassword = await request.post(API, { data: { email: EXISTING_EMAIL, password: 'wrongpassword' } });
  const resNoEmail = await request.post(API, { data: { email: 'khongtontai@example.com', password: PASSWORD } });

  expect(resWrongPassword.status()).toBe(resNoEmail.status());

  const bodyWrongPassword = await assertErrorShape(resWrongPassword, resWrongPassword.status());
  const bodyNoEmail = await assertErrorShape(resNoEmail, resNoEmail.status());
  // Không so requestId — mỗi request có requestId riêng, đó là bình thường.
  expect(bodyWrongPassword.code).toBe(bodyNoEmail.code);
  expect(bodyWrongPassword.message).toBe(bodyNoEmail.message);
});