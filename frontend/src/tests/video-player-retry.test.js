import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Unit Test: Kiểm tra cơ chế Snapshot Queue & Network Retry của VideoPlayer
 * Tương ứng với logic bất đồng bộ trong VideoPlayer.tsx
 */
class VideoPlayerSyncHarness {
  constructor({ lessonId = 'lesson-1', durationFromDB = 200, canTrackProgress = true, mockPostApi }) {
    this.lessonId = lessonId;
    this.durationFromDB = durationFromDB;
    this.canTrackProgress = canTrackProgress;
    this.mockPostApi = mockPostApi;

    this.isMounted = true;
    this.isSyncing = false;
    this.hasInteracted = true;
    this.stopTracking = !canTrackProgress;
    this.pendingSnapshot = null;
    this.retryTimeoutCallback = null;
    this.syncState = 'idle';
    this.errorMessage = null;

    this.callHistory = [];
  }

  async executeSave(snapshotLessonId, watchedSeconds) {
    if (this.stopTracking || !this.canTrackProgress || !this.hasInteracted) return;

    try {
      this.isSyncing = true;
      if (this.isMounted) this.syncState = 'syncing';

      const response = await this.mockPostApi(`/lessons/${snapshotLessonId}/progress`, {
        watchedSeconds,
      });

      this.callHistory.push({ lessonId: snapshotLessonId, watchedSeconds, status: 200 });
      if (this.isMounted) {
        this.syncState = 'idle';
        this.errorMessage = null;
      }
      return response;
    } catch (error) {
      const status = error.response?.status;
      this.callHistory.push({ lessonId: snapshotLessonId, watchedSeconds, status: status || 0, error });

      if (status === 403 || status === 400) {
        if (this.isMounted) {
          this.syncState = 'error';
          this.errorMessage = status === 403 ? 'Không có quyền' : 'Dữ liệu không hợp lệ';
        }
        this.stopTracking = true;
        this.pendingSnapshot = null;
      } else if (!error.response || status >= 500) {
        if (!this.isMounted) {
          return; // Rời player: dập tắt hoàn toàn retry
        }

        this.syncState = 'retrying';
        this.errorMessage = 'Mất kết nối mạng. Đang thử lại...';

        // Lưu callback retry thay vì chờ 5000ms thực tế
        this.retryTimeoutCallback = () => {
          this.retryTimeoutCallback = null;
          if (!this.isMounted || this.stopTracking) {
            this.pendingSnapshot = null;
            return;
          }
          const targetLessonId = this.pendingSnapshot?.lessonId ?? snapshotLessonId;
          const targetSeconds = this.pendingSnapshot?.watchedSeconds ?? watchedSeconds;
          this.pendingSnapshot = null;
          return this.executeSave(targetLessonId, targetSeconds);
        };
      }
    } finally {
      this.isSyncing = false;

      // KIỂM TRA ĐIỀU KIỆN CHỐNG REGRESSION:
      // Nếu đang trong lịch hẹn retry, KHÔNG xóa pendingSnapshot để timer retry lấy được vị trí mới nhất!
      if (this.retryTimeoutCallback) {
        // Giữ nguyên pendingSnapshot
      } else if (this.pendingSnapshot && !this.stopTracking) {
        const nextSnapshot = this.pendingSnapshot;
        this.pendingSnapshot = null;
        this.executeSave(nextSnapshot.lessonId, nextSnapshot.watchedSeconds);
      }
    }
  }

  updatePendingSnapshot(lessonId, watchedSeconds) {
    this.pendingSnapshot = { lessonId, watchedSeconds };
  }

  triggerRetry() {
    if (this.retryTimeoutCallback) {
      const cb = this.retryTimeoutCallback;
      return cb();
    }
  }

  unmount() {
    this.isMounted = false;
    this.retryTimeoutCallback = null;
  }
}

test('VideoPlayer Retry: POST 100 đang chờ, pending nhận 120, POST 100 lỗi mạng -> retry phải gửi 120 thay vì 100', async () => {
  let rejectFirstPost;

  const firstPostPromise = new Promise((_, reject) => {
    rejectFirstPost = reject;
  });

  const harness = new VideoPlayerSyncHarness({
    lessonId: 'lesson-101',
    mockPostApi: async (url, data) => {
      if (data.watchedSeconds === 100) {
        return firstPostPromise;
      }
      return { data: { percent: 60, completed: false, lastPosition: data.watchedSeconds } };
    },
  });

  // 1. Bắt đầu POST vị trí 100 (đang chờ kết quả)
  const syncPromise = harness.executeSave('lesson-101', 100);
  assert.equal(harness.isSyncing, true, 'isSyncing phải là true khi request đang gửi');

  // 2. Trong lúc request 100 đang in-flight, học viên xem tiếp đến 120 (pending cập nhật 120)
  harness.updatePendingSnapshot('lesson-101', 120);
  assert.deepEqual(harness.pendingSnapshot, { lessonId: 'lesson-101', watchedSeconds: 120 });

  // 3. Request 100 gặp lỗi mạng (Network Error / status >= 500)
  rejectFirstPost({ response: null });
  await syncPromise;

  // 4. Xác nhận trạng thái sau lỗi:
  // - syncState phải chuyển sang 'retrying'
  // - retryTimeoutCallback phải tồn tại
  // - QUAN TRỌNG: pendingSnapshot KHÔNG được bị xóa về null trong finally!
  assert.equal(harness.syncState, 'retrying');
  assert.notEqual(harness.retryTimeoutCallback, null, 'Phải có timer retry được lên lịch');
  assert.deepEqual(
    harness.pendingSnapshot,
    { lessonId: 'lesson-101', watchedSeconds: 120 },
    'pendingSnapshot (120) phải được BẢO TOÀN trong finally khi đang chờ retry!'
  );

  // 5. Khi timer retry kích hoạt:
  await harness.triggerRetry();

  // 6. Kiểm tra lịch sử gọi API:
  // Lần 1: gửi 100 (thất bại)
  // Lần 2: RETRY PHẢI GỬI 120 (thành công)
  assert.equal(harness.callHistory.length, 2);
  assert.equal(harness.callHistory[0].watchedSeconds, 100);
  assert.equal(harness.callHistory[0].status, 0); // Thất bại
  assert.equal(harness.callHistory[1].watchedSeconds, 120, 'Retry phải gửi chính xác vị trí mới nhất là 120!');
  assert.equal(harness.callHistory[1].status, 200);

  // 7. Sau khi retry đã gửi xong, pendingSnapshot mới được dọn dẹp về null
  assert.equal(harness.pendingSnapshot, null, 'pendingSnapshot phải được dọn dẹp sau khi gửi thành công');
});

test('VideoPlayer Unmount: Không kích hoạt timer retry ngầm sau khi đã rời player', async () => {
  const harness = new VideoPlayerSyncHarness({
    lessonId: 'lesson-101',
    mockPostApi: async () => {
      throw { response: null }; // Giả lập lỗi mạng
    },
  });

  // Giả lập rời player (unmount)
  harness.unmount();

  // Gửi snapshot cuối khi unmount
  await harness.executeSave('lesson-101', 150);

  // Vì đã unmount, không được tạo retry timer
  assert.equal(harness.retryTimeoutCallback, null, 'Không được lên lịch retry khi player đã unmount');
  assert.equal(harness.callHistory.length, 1);
});
