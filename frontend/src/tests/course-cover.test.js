import test from 'node:test';
import assert from 'node:assert/strict';
import {event, loadSource, render} from './helpers/render.js';
const {CourseCover} = loadSource('components/CourseCover.tsx');

test('course covers work offline, have accessible names and unique gradient IDs', async t => {
  const a=await render(CourseCover,{title:'React từ Cơ bản',category:'Web Dev'});
  const b=await render(CourseCover,{title:'Python cho Phân tích Dữ liệu',category:'AI'});
  t.after(()=>a.unmount());t.after(()=>b.unmount());
  assert.match(a.container.querySelector('svg').getAttribute('aria-label'),/React từ Cơ bản/);
  assert.equal(a.container.querySelector('img'),null);
  assert.notEqual(a.container.querySelector('linearGradient').id,b.container.querySelector('linearGradient').id);
  assert.match(a.container.textContent,/REACT/);assert.match(b.container.textContent,/PYTHON/);
});

test('a broken remote cover falls back to the illustration and a new URL can load', async t => {
  const view=await render(CourseCover,{title:'SQL',image:'https://example.invalid/broken.jpg'});
  t.after(()=>view.unmount());
  await event(view.container.querySelector('img'),'error');
  assert.equal(view.container.querySelector('img'),null);
  assert.ok(view.container.querySelector('svg'));
  await view.update({title:'SQL',image:'https://example.invalid/new.jpg'});
  assert.equal(view.container.querySelector('img').getAttribute('src'),'https://example.invalid/new.jpg');
});

test('untrusted course titles remain text in the accessible label', async t => {
  const title='<script>alert(1)</script>';
  const view=await render(CourseCover,{title});t.after(()=>view.unmount());
  assert.equal(view.container.querySelector('script'),null);
  assert.equal(view.container.querySelector('svg').getAttribute('aria-label'),'Ảnh bìa khóa học '+title);
});
