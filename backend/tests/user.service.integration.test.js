const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const bcrypt = require('bcrypt');

const { createStudent } = require('../services/user.service');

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
  } finally {
    try {
      await db.query('ROLLBACK');
    } finally {
      await db.end();
    }
  }
});