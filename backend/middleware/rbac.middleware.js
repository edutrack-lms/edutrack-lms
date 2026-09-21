function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.auth || !roles.includes(req.auth.user.role)) {
      const error = new Error('Bạn không có quyền thực hiện thao tác này.');
      error.code = 'FORBIDDEN';
      error.status = 403;
      return next(error);
    }

    return next();
  };
}

module.exports = { requireRoles };
