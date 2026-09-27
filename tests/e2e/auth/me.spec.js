import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, resetUsersTable, insertUser, setUserStatus } from '../helpers/db.js';
import { signExpiredAccessToken, tamperToken } from '../helpers/tokens.js';
import { assertErrorShape } from '../helpers/assertions.js';

const LOGIN_API = '/api/v1/auth/login';
const ME_API = '/api/v1/auth/me';
const PASSWORD = 'password123';

let db;
let passwordHash;

test.beforeAll(async () => {
  db = await getDbClient();
  passwordHash = await bcrypt.hash(PASSWORD, 12);
});

test.afterAll(async () => {
  await db?.end();
});

test.beforeEach(async () => {
  await resetUsersTable(db);
});

async function createUserAndLogin(request, email) {
  const user = await insertUser(db, { name: 'Me User', email, passwordHash, role: 'student', status: 'active' });
  const res = await request.post(LOGIN_API, { data: { email, password: PASSWORD } });
  expect(res.status(), 'login phải thành công trước khi test /me').toBe(200);
  const tokens = await res.json();
  return { user, ...tokens };
}

test('không có Authorization header → 401 { code, message, requestId }', async ({ request }) => {
  const res = await request.get(ME_API);
  await assertErrorShape(res, 401);
});

test('thiếu tiền tố "Bearer" → 401 { code, message, requestId }', async ({ request }) => {
  const { accessToken } = await createUserAndLogin(request, 'me1@example.com');
  const res = await request.get(ME_API, { headers: { Authorization: accessToken } });
  await assertErrorShape(res, 401);
});

test('token sai (chữ ký bị chỉnh sửa) → 401 { code, message, requestId }', async ({ request }) => {
  const { accessToken } = await createUserAndLogin(request, 'me2@example.com');
  const res = await request.get(ME_API, { headers: { Authorization: `Bearer ${tamperToken(accessToken)}` } });
  await assertErrorShape(res, 401);
});

test('token hết hạn → 401 { code, message, requestId }', async ({ request }) => {
  const { user } = await createUserAndLogin(request, 'me3@example.com');
  // ADAPT: payload phải khớp payload thật backend dùng khi sign access token
  const expired = signExpiredAccessToken({ sub: user.id, role: user.role });
  const res = await request.get(ME_API, { headers: { Authorization: `Bearer ${expired}` } });
  await assertErrorShape(res, 401);
});

test('dùng refresh token cho /me → 401 { code, message, requestId }', async ({ request }) => {
  const { refreshToken } = await createUserAndLogin(request, 'me4@example.com');
  const res = await request.get(ME_API, { headers: { Authorization: `Bearer ${refreshToken}` } });
  await assertErrorShape(res, 401);
});

test('token hợp lệ → 200', async ({ request }) => {
  const { accessToken } = await createUserAndLogin(request, 'me5@example.com');
  const res = await request.get(ME_API, { headers: { Authorization: `Bearer ${accessToken}` } });
  expect(res.status()).toBe(200);
});

test('user đã suspended sau khi cấp token → vẫn bị từ chối, 401 { code, message, requestId }', async ({ request }) => {
  const { accessToken } = await createUserAndLogin(request, 'me6@example.com');
  await setUserStatus(db, 'me6@example.com', 'suspended');
  const res = await request.get(ME_API, { headers: { Authorization: `Bearer ${accessToken}` } });
  await assertErrorShape(res, 401); // ADAPT status nếu team thống nhất mã khác
});

test('response chỉ chứa field public (không có password/hash)', async ({ request }) => {
  const { accessToken } = await createUserAndLogin(request, 'me7@example.com');
  const res = await request.get(ME_API, { headers: { Authorization: `Bearer ${accessToken}` } });
  const body = await res.json();
  expect(body.password).toBeUndefined();
  expect(body.passwordHash).toBeUndefined();
  expect(body.password_hash).toBeUndefined();
  expect(body.email).toBeTruthy();
});