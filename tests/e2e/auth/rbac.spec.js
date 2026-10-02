import { test, expect } from '@playwright/test';
import bcrypt from 'bcryptjs';
import { getDbClient, resetUsersTable, insertUser } from '../helpers/db.js';
import { protectedRoutes } from '../helpers/config.js';
import { assertErrorShape } from '../helpers/assertions.js';

const LOGIN_API = '/api/v1/auth/login';
const PASSWORD = 'password123';
const ROLES = ['student', 'instructor', 'admin'];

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

async function createUserWithRole(request, role, email) {
  await insertUser(db, { name: `${role} user`, email, passwordHash, role, status: 'active' });
  const res = await request.post(LOGIN_API, { data: { email, password: PASSWORD } });
  expect(res.status(), `login phải thành công cho role ${role} trước khi test RBAC`).toBe(200);
  const { accessToken } = await res.json();
  return accessToken;
}

if (protectedRoutes.length === 0) {
  // Đúng theo mục B của tài liệu phân công: để pending, ghi rõ dependency tới M2 /
  // tới khi endpoint admin & instructor thật tồn tại (điền vào e2e/helpers/config.js).
  test.skip('RBAC: [PENDING] chưa có admin/instructor endpoint thật — điền e2e/helpers/config.js khi sẵn sàng', async () => {});
} else {
  for (const route of protectedRoutes) {
    test(`chưa authenticate, gọi ${route.method} ${route.path} → 401 { code, message, requestId }`, async ({ request }) => {
      const res = await request.fetch(route.path, { method: route.method });
      await assertErrorShape(res, 401);
    });

    for (const role of ROLES) {
      const shouldAllow = route.allowedRoles.includes(role);
      test(`${role} gọi ${route.method} ${route.path} → ${shouldAllow ? '200' : '403 { code, message, requestId }'}`, async ({ request }) => {
        const token = await createUserWithRole(request, role, `${role}-${route.path}-${Date.now()}@example.com`);
        const res = await request.fetch(route.path, {
          method: route.method,
          headers: { Authorization: `Bearer ${token}` },
        });
        if (shouldAllow) {
          expect(res.status(), `mong đợi thành công, nhận được ${res.status()}`).toBeLessThan(300);
        } else {
          await assertErrorShape(res, 403);
        }
      });
    }
  }
}