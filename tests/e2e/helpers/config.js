// Mỗi entry: { method, path, allowedRoles }
//   - allowedRoles liệt kê MỌI role được phép gọi thành công (vd. admin endpoint
//     nhưng admin cũng được phép thì để ['admin']; nếu instructor & admin đều
//     được phép thì ['instructor', 'admin']).
//
// rbac.test.js sẽ tự động:
//   - test chưa-authenticate -> 401 cho mỗi route
//   - test mỗi role trong {student, instructor, admin}: nếu role nằm trong
//     allowedRoles thì expect < 300, ngược lại expect 403

export const protectedRoutes = [
  // Ví dụ — bỏ comment và sửa path thật khi endpoint tồn tại:
  // { method: 'GET', path: '/api/v1/admin/users', allowedRoles: ['admin'] },
  // { method: 'GET', path: '/api/v1/instructor/courses', allowedRoles: ['instructor', 'admin'] },
];
