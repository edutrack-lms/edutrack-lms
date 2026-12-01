const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');

const {
  BCRYPT_COST,
  hashPassword,
  verifyPassword
} = require('../services/password.service');

test('Hash giữ đúng bcrypt cost 12 theo tiêu chí NFR-01', async () => {
  const hash = await hashPassword('TestOnly@123');

  assert.equal(BCRYPT_COST, 12);
  assert.equal(bcrypt.getRounds(hash), BCRYPT_COST);
});

test('Mật khẩu đúng được chấp nhận, mật khẩu sai bị từ chối', async () => {
  const hash = await hashPassword('TestOnly@123');

  assert.equal(await verifyPassword('TestOnly@123', hash), true);
  assert.equal(await verifyPassword('WrongOnly@123', hash), false);
});

test('Cùng mật khẩu tạo ra hai hash khác nhau', async () => {
  const first = await hashPassword('TestOnly@123');
  const second = await hashPassword('TestOnly@123');

  assert.notEqual(first, second);
  assert.equal(await verifyPassword('TestOnly@123', first), true);
  assert.equal(await verifyPassword('TestOnly@123', second), true);
});

test('Từ chối mật khẩu dưới 8 ký tự', async () => {
  await assert.rejects(
    () => hashPassword('short'),
    { code: 'INVALID_PASSWORD' }
  );
});

test('Chấp nhận 72 byte, từ chối hơn 72 byte', async () => {
  const password = 'a'.repeat(72);
  const hash = await hashPassword(password);

  assert.equal(await verifyPassword(password, hash), true);

  await assert.rejects(
    () => hashPassword('a'.repeat(73)),
    { code: 'INVALID_PASSWORD' }
  );

  assert.equal(
    await verifyPassword('a'.repeat(73), hash),
    false
  );
});

test('Giới hạn tính theo byte UTF-8, không chỉ số ký tự', async () => {
  await assert.rejects(
    () => hashPassword('ắ'.repeat(25)),
    { code: 'INVALID_PASSWORD' }
  );
});

test('Từ chối đầu vào không phải chuỗi', async () => {
  await assert.rejects(
    () => hashPassword(null),
    { code: 'INVALID_PASSWORD' }
  );

  assert.equal(await verifyPassword(null, 'invalid-hash'), false);
});
