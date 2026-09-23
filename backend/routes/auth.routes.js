const express = require('express');
const {
  createStudent,
  findUserByEmail,
  findUserById,
  verifyUserPassword
} = require('../services/user.service');
const { createAuthMiddleware } = require('../middleware/auth.middleware');

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : email;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function validationError(message) {
  const error = new Error(message);
  error.code = 'INVALID_REQUEST';
  error.status = 400;
  return error;
}

function validateRegister(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Dữ liệu đăng ký không hợp lệ.');
  }
  const email = normalizeEmail(body.email);
  if (
    typeof body.name !== 'string' ||
    body.name.trim().length === 0 ||
    [...body.name.trim()].length > 255
  ) {
    throw validationError('Tên không hợp lệ.');
  }
  if (
    typeof email !== 'string' ||
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw validationError('Email không hợp lệ.');
  }
  if (typeof body.password !== 'string' || [...body.password].length < 8) {
    throw validationError('Mật khẩu phải có ít nhất 8 ký tự.');
  }
  return { name: body.name, email, password: body.password };
}

function validateLogin(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Dữ liệu đăng nhập không hợp lệ.');
  }
  const email = normalizeEmail(body.email);
  if (
    typeof email !== 'string' ||
    email.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof body.password !== 'string' ||
    body.password.length === 0
  ) {
    throw validationError('Email hoặc mật khẩu không hợp lệ.');
  }
  return { email, password: body.password };
}

function createAuthRouter({ db, tokenService }) {
  const router = express.Router();
  const authenticate = createAuthMiddleware({
    db,
    tokenService,
    findUserById
  });

  router.post('/register', async (req, res, next) => {
    try {
      const input = validateRegister(req.body);
      const user = await createStudent(db, input);
      res.status(201).json({ user: publicUser(user) });
    } catch (error) {
      next(error);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const input = validateLogin(req.body);
      const user = await findUserByEmail(db, input.email);

      if (!user || !(await verifyUserPassword(user, input.password))) {
        const error = new Error('Email hoặc mật khẩu không chính xác.');
        error.code = 'AUTH_INVALID_CREDENTIALS';
        error.status = 401;
        throw error;
      }
      if (user.status !== 'active') {
        const error = new Error('Tài khoản đã bị tạm ngưng.');
        error.code = 'AUTH_ACCOUNT_SUSPENDED';
        error.status = 403;
        throw error;
      }

      res.json({
        ...tokenService.issueTokenPair(user),
        user: publicUser(user)
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', authenticate, (req, res) => {
    res.json(publicUser(req.auth.user));
  });

  return router;
}

module.exports = { createAuthRouter, normalizeEmail, publicUser };
