import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Unit Test: Kiểm tra Race-Condition khi chuyển trang trong quá trình Enroll Course
 * Tương ứng với logic bất đồng bộ trong CourseDetail.tsx
 */
class CourseDetailEnrollHarness {
  constructor({ initialCourseId = 'course-A', mockApi }) {
    this.currentCourseId = initialCourseId;
    this.currentCourseIdRef = { current: initialCourseId };
    this.mockApi = mockApi;

    this.courseState = null;
    this.isEnrolling = false;
  }

  // Giả lập người dùng chuyển sang khóa học khác
  navigateToCourse(newCourseId) {
    this.currentCourseId = newCourseId;
    this.currentCourseIdRef.current = newCourseId;
  }

  // Giả lập hàm handleEnroll trong CourseDetail.tsx
  async handleEnroll() {
    const targetCourseId = this.currentCourseId;
    this.isEnrolling = true;

    try {
      await this.mockApi.post(`/courses/${targetCourseId}/enroll`);
      const res = await this.mockApi.get(`/courses/${targetCourseId}`);

      // CHỐNG GHI ĐÈ: Chỉ cập nhật state nếu route hiện tại vẫn là targetCourseId
      if (this.currentCourseIdRef.current === targetCourseId) {
        this.courseState = res.data;
      }
    } catch (error) {
      if (error.response?.status === 409) {
        try {
          const res = await this.mockApi.get(`/courses/${targetCourseId}`);
          if (this.currentCourseIdRef.current === targetCourseId) {
            this.courseState = res.data;
          }
        } catch {
          // Bỏ qua lỗi
        }
      }
    } finally {
      if (this.currentCourseIdRef.current === targetCourseId) {
        this.isEnrolling = false;
      }
    }
  }
}

test('CourseDetail Enroll Race: Đang enroll Course A, chuyển sang Course B -> response của A KHÔNG được ghi đè lên B (Trường hợp 200/201)', async () => {
  let resolveEnrollA;
  const enrollAPromise = new Promise((resolve) => {
    resolveEnrollA = resolve;
  });

  const harness = new CourseDetailEnrollHarness({
    initialCourseId: 'course-A',
    mockApi: {
      post: async (url) => {
        if (url === '/courses/course-A/enroll') {
          return enrollAPromise;
        }
      },
      get: async (url) => {
        if (url === '/courses/course-A') {
          return { data: { id: 'course-A', title: 'Khóa học A' } };
        }
        if (url === '/courses/course-B') {
          return { data: { id: 'course-B', title: 'Khóa học B' } };
        }
      },
    },
  });

  // 1. Học viên bấm Enroll khóa A
  const enrollAction = harness.handleEnroll();
  assert.equal(harness.isEnrolling, true);

  // 2. Trước khi request A hoàn tất, học viên click chuyển sang khóa B
  harness.navigateToCourse('course-B');
  harness.courseState = { id: 'course-B', title: 'Khóa học B' }; // Dữ liệu của B đã nạp

  // 3. Response của A trả về thành công
  resolveEnrollA({ status: 201 });
  await enrollAction;

  // 4. KIỂM TRA: Dữ liệu của A KHÔNG được ghi đè lên courseState của B!
  assert.equal(harness.courseState.id, 'course-B', 'State của Course B không được bị ghi đè bởi response của Course A!');
  assert.equal(harness.courseState.title, 'Khóa học B');
});

test('CourseDetail Enroll Race: Đang enroll Course A, chuyển sang Course B -> response 409 Conflict của A KHÔNG được ghi đè lên B', async () => {
  let rejectEnrollA;
  const enrollAPromise = new Promise((_, reject) => {
    rejectEnrollA = reject;
  });

  const harness = new CourseDetailEnrollHarness({
    initialCourseId: 'course-A',
    mockApi: {
      post: async (url) => {
        if (url === '/courses/course-A/enroll') {
          return enrollAPromise;
        }
      },
      get: async (url) => {
        if (url === '/courses/course-A') {
          return { data: { id: 'course-A', title: 'Khóa học A (Đã đăng ký)' } };
        }
      },
    },
  });

  // 1. Bấm enroll A
  const enrollAction = harness.handleEnroll();

  // 2. Chuyển sang B
  harness.navigateToCourse('course-B');
  harness.courseState = { id: 'course-B', title: 'Khóa học B' };

  // 3. Request A trả về lỗi 409 Conflict (đã enroll trước đó)
  rejectEnrollA({ response: { status: 409 } });
  await enrollAction;

  // 4. KIỂM TRA: Dù là nhánh 409 fetch lại, Course A cũng KHÔNG được ghi đè Course B!
  assert.equal(harness.courseState.id, 'course-B', 'Nhánh 409 của Course A không được ghi đè lên Course B');
  assert.equal(harness.courseState.title, 'Khóa học B');
});

test('CourseDetail Enroll Normal: Học viên ở nguyên Course A -> setCourse được cập nhật đúng dữ liệu của Course A', async () => {
  const harness = new CourseDetailEnrollHarness({
    initialCourseId: 'course-A',
    mockApi: {
      post: async () => ({ status: 201 }),
      get: async () => ({ data: { id: 'course-A', title: 'Khóa học A', isEnrolled: true } }),
    },
  });

  await harness.handleEnroll();

  assert.equal(harness.courseState.id, 'course-A');
  assert.equal(harness.courseState.isEnrolled, true);
  assert.equal(harness.isEnrolling, false);
});
