import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSource } from './helpers/render.js';

for (const hasSavedLogin of [true, false]) {
  test(`preview isolates mock auth without changing ${hasSavedLogin ? 'a saved login' : 'empty browser storage'}`, async t => {
    window.localStorage.clear();
    t.after(() => window.localStorage.clear());
    const saved = JSON.stringify({ state: { token: 'synthetic-access', refreshToken: 'synthetic-refresh' }, version: 0 });
    if (hasSavedLogin) window.localStorage.setItem('auth-storage', saved);
    const { useAuthStore } = loadSource('store/authStore.ts');
    const { initializePreviewAuth } = loadSource('tests/helpers/previewAuth.ts', {
      '@/store/authStore': { useAuthStore },
    });

    initializePreviewAuth();
    assert.equal(useAuthStore.getState().user.role, 'instructor');
    assert.equal(useAuthStore.getState().token, null);
    assert.equal(useAuthStore.getState().refreshToken, null);
    assert.equal(window.localStorage.getItem('auth-storage'), hasSavedLogin ? saved : null);

    // Subsequent persistence operations must stay isolated as well.
    await useAuthStore.persist.rehydrate();
    useAuthStore.getState().logout();
    useAuthStore.persist.clearStorage();
    assert.equal(window.localStorage.getItem('auth-storage'), hasSavedLogin ? saved : null);

    // A fresh product store still hydrates the original saved session.
    const fresh = loadSource('store/authStore.ts').useAuthStore;
    assert.equal(fresh.getState().token, hasSavedLogin ? 'synthetic-access' : null);
    assert.equal(fresh.getState().refreshToken, hasSavedLogin ? 'synthetic-refresh' : null);
  });
}
