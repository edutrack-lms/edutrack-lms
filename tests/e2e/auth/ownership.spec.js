import { test } from '@playwright/test';

// PENDING — phụ thuộc Course API (BE-COURSE-01, Quân) và Submission API
// (Sprint 5, endpoint chưa tồn tại). Theo mục B của tài liệu phân công: các
// test này được ghi lại như "test contract" và để pending cho tới khi
// endpoint tồn tại. Khi API sẵn sàng, hiện thực hoá theo pattern trong
// rbac.spec.js (getDbClient/resetUsersTable/insertUser + login thật qua
// API + assertErrorShape), rồi bỏ test.skip.
//
// Cập nhật Sprint 3 (QA-COURSE-01, theo docs/sprint3-handoff.md mục 1.2):
// bổ sung 2 case course-ownership (BR-07, SEC-04). Gộp vào đây thay vì để
// riêng tests/e2e/course/ownership.spec.js — quyết định của Tài.
// Case Submission KHÔNG đổi, vẫn dời sang Sprint 5.

test.skip(
  'instructor sửa course của chính mình → cho phép [PENDING - phụ thuộc BE-COURSE-01]',
  async () => {}
);

test.skip(
  'instructor sửa course của người khác → 403 [PENDING - phụ thuộc BE-COURSE-01]',
  async () => {}
);

test.skip('student đọc submission của student khác → 403 [PENDING - phụ thuộc M2]', async () => {});