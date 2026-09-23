const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const bcrypt = require('bcrypt');

const {
  createStudent,
  findUserByEmail,
  findUserById,
  normalizeEmail,
  isActiveUser
} = require('../services/user.service');

// MỚI THÊM — normalizeEmail là hàm thuần (không cần DB), test riêng ngoài transaction.
test('normalizeEmail', () => {
  assert.equal(normalizeEmail('  Student@Example.COM  '), 'student@example.com');
  assert.equal(normalizeEmail('a@b.com'), 'a@b.com');
});

// MỚI THÊM — isActiveUser cũng là hàm thuần, không cần DB.
test('isActiveUser', () => {
  assert.equal(isActiveUser({ status: 'active' }), true);
  assert.equal(isActiveUser({ status: 'suspended' }), false);
  assert.equal(isActiveUser(null), false);
});

test('Kiểm thử tạo tài khoản trên PostgreSQL', async (t) => {
  const db = new Client({
    host: '127.0.0.1',
    port: 5432,
    user: 'postgres',
    password: process.env.PGPASSWORD,
    database: 'edutrack_lms',
    connectionTimeoutMillis: 5000
  });

  await db.connect();

  try {
    await db.query('BEGIN');

    const input = {
      name: 'Sprint 2 Test',
      email: `test-${randomUUID()}@example.com`,
      password: randomUUID(),
      role: 'admin'
    };

    let createdUser;

    await t.test('Tạo tài khoản student, không trả mật khẩu', async () => {
      createdUser = await createStudent(db, input);

      assert.ok(createdUser.id);
      assert.equal(createdUser.email, input.email);

      // Không cho người đăng ký tự chọn quyền admin.
      assert.equal(createdUser.role, 'student');
      assert.equal(Object.hasOwn(createdUser, 'password'), false);
      assert.equal(Object.hasOwn(createdUser, 'password_hash'), false);
      assert.equal(Object.hasOwn(createdUser, 'passwordHash'), false);
    });

    await t.test('Database lưu bcrypt với cost >= 10', async () => {
      assert.ok(createdUser, 'Bước tạo tài khoản phải thành công');

      const result = await db.query(
        'SELECT password_hash FROM users WHERE id = $1',
        [createdUser.id]
      );

      assert.equal(result.rowCount, 1);

      const storedHash = result.rows[0].password_hash;

      // Chỉ kiểm tra boolean để lỗi test không in mật khẩu.
      assert.ok(
        storedHash !== input.password,
        'Không được lưu mật khẩu dạng rõ'
      );

      assert.ok(bcrypt.getRounds(storedHash) >= 10);
      assert.ok(await bcrypt.compare(input.password, storedHash));
      assert.equal(
        await bcrypt.compare('incorrect-password', storedHash),
        false
      );
    });

    await t.test('Email trùng bị từ chối, chỉ có một tài khoản', async () => {
      assert.ok(createdUser, 'Bước tạo tài khoản phải thành công');

      await assert.rejects(
        () => createStudent(db, input),
        { code: 'EMAIL_ALREADY_EXISTS' }
      );

      const result = await db.query(
        'SELECT COUNT(*)::int AS total FROM users WHERE email = $1',
        [input.email]
      );

      assert.equal(result.rows[0].total, 1);
    });

    // MỚI THÊM — email trùng dù khác hoa/thường và có khoảng trắng thừa vẫn phải bị chặn.
    await t.test('Email trùng bị từ chối kể cả khác hoa/thường và khoảng trắng', async () => {
      assert.ok(createdUser, 'Bước tạo tài khoản phải thành công');

      const variedCaseInput = {
        ...input,
        email: `  ${input.email.toUpperCase()}  `,
        password: randomUUID()
      };

      await assert.rejects(
        () => createStudent(db, variedCaseInput),
        { code: 'EMAIL_ALREADY_EXISTS' }
      );

      const result = await db.query(
        'SELECT COUNT(*)::int AS total FROM users WHERE email = $1',
        [input.email]
      );

      assert.equal(result.rows[0].total, 1);
    });

    // MỚI THÊM — findUserByEmail phải tìm đúng user, tự chuẩn hóa email trước khi query.
    await t.test('findUserByEmail tìm đúng user dù input có hoa/thường và khoảng trắng', async () => {
      assert.ok(createdUser, 'Bước tạo tài khoản phải thành công');

      const found = await findUserByEmail(db, `  ${input.email.toUpperCase()}  `);

      assert.ok(found);
      assert.equal(found.id, createdUser.id);
      assert.equal(found.email, input.email);
      assert.ok(found.password_hash, 'findUserByEmail phải trả password_hash để Quân dùng cho login');
    });

    // MỚI THÊM — findUserByEmail trả về null (không ném lỗi) khi không tìm thấy.
    await t.test('findUserByEmail trả về null khi không tồn tại', async () => {
      const found = await findUserByEmail(db, `khong-ton-tai-${randomUUID()}@example.com`);
      assert.equal(found, null);
    });

    // MỚI THÊM — findUserById tìm đúng user theo id.
    await t.test('findUserById tìm đúng user theo id', async () => {
      assert.ok(createdUser, 'Bước tạo tài khoản phải thành công');

      const found = await findUserById(db, createdUser.id);

      assert.ok(found);
      assert.equal(found.id, createdUser.id);
      assert.equal(found.email, input.email);
    });

    // MỚI THÊM — findUserById trả về null khi id không tồn tại.
    await t.test('findUserById trả về null khi id không tồn tại', async () => {
      const found = await findUserById(db, randomUUID());
      assert.equal(found, null);
    });
  } finally {
    try {
      await db.query('ROLLBACK');
    } finally {
      await db.end();
    }
  }
});
