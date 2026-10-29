import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSource, render, event } from './helpers/render.js';

const { trackWatchSession } = loadSource('lib/watch-session.ts');
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

test('real Watch tracker excludes pause, buffering and seeking; counts wall time at any playback rate', async () => {
  let clock = 0;
  const calls = [], video = document.createElement('video');
  Object.defineProperty(video, 'paused', { value: false, configurable: true });
  Object.defineProperty(video, 'readyState', { value: 4 });
  video.playbackRate = 2;
  const transport = { post: async (url, body) => calls.push({ url, body }), put: async (url, body) => calls.push({ url, body }) };
  const stop = trackWatchSession(video, 'lesson', transport, () => clock, 'session');
  const fire = async type => { video.dispatchEvent(new window.Event(type)); await settle(); };
  try {
    await fire('playing');
    clock = 10000; video.currentTime = 100; await fire('waiting');
    assert.equal(calls.at(-1).body.sessionWatchSeconds, 10);
    clock = 60000; await fire('playing'); // buffering contributes zero
    clock = 65000; await fire('seeking');
    video.currentTime = 2; clock = 90000; await fire('seeked');
    clock = 95000; await fire('pause');
    assert.equal(calls.at(-1).body.sessionWatchSeconds, 20);
    clock = 200000; stop(); await settle();
    assert.equal(calls.at(-1).body.sessionWatchSeconds, 20);
    assert.equal(calls.at(-1).body.ended, true);
    assert.equal(calls.filter(c => c.url === '/lessons/lesson/watch-sessions').length, 1);
  } finally { stop(); }
});

test('Watch tracker retries cumulative counter after network loss and stops on denied access', async () => {
  let clock = 0, fail = true;
  const samples = [], video = document.createElement('video');
  const stop = trackWatchSession(video, 'lesson', {
    post: async () => ({}),
    put: async (_, body) => {
      samples.push(body.sessionWatchSeconds);
      if (fail) throw { response: { status: 503 } };
    },
  }, () => clock, 'session');
  try {
    video.dispatchEvent(new window.Event('playing')); await settle();
    clock = 10000; video.dispatchEvent(new window.Event('pause')); await settle();
    assert.equal(samples.at(-1), 10);
    fail = false;
    window.dispatchEvent(new window.Event('online')); await settle();
    assert.equal(samples.at(-1), 10);
    stop(); await settle();
  } finally { stop(); }
  let attempts = 0;
  const deniedStop = trackWatchSession(video, 'denied', {
    post: async () => { attempts++; throw { response: { status: 403 } }; }, put: async () => ({}),
  }, () => clock, 'denied');
  video.dispatchEvent(new window.Event('playing')); await settle();
  window.dispatchEvent(new window.Event('online')); await settle();
  deniedStop();
  assert.equal(attempts, 1);
});

test('VideoPlayer mounts the actual tracker; instructor preview produces no Watch traffic', async () => {
  const calls = [];
  const { VideoPlayer } = loadSource('components/VideoPlayer.tsx', {
    '@/lib/api': { api: { post: async (url, body) => { calls.push({ url, body }); return { data: {} }; }, put: async (url, body) => { calls.push({ url, body }); return { data: {} }; } } },
  });
  const player = await render(VideoPlayer, { lessonId: 'lesson', url: '/video', durationFromDB: 120, canTrackProgress: true }, { strict: true });
  try {
    await event(player.container.querySelector('video'), 'playing'); await settle();
    assert.equal(calls.filter(c => c.url.endsWith('/watch-sessions')).length, 1);
  } finally { await player.unmount(); }
  calls.length = 0;
  const preview = await render(VideoPlayer, { lessonId: 'preview', url: '/video', durationFromDB: 120, canTrackProgress: false });
  await event(preview.container.querySelector('video'), 'playing'); await settle();
  await preview.unmount();
  assert.equal(calls.length, 0);
});
