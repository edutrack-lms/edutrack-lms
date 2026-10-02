import { expect } from '@playwright/test';

export async function assertErrorShape(res, expectedStatus) {
  expect(res.status()).toBe(expectedStatus);
  const body = await res.json();
  expect(typeof body.code, 'thiếu/sai kiểu field "code" trong error response').toBe('string');
  expect(typeof body.message, 'thiếu/sai kiểu field "message" trong error response').toBe('string');
  expect(typeof body.requestId, 'thiếu/sai kiểu field "requestId" trong error response').toBe('string');
  return body;
}
