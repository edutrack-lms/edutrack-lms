import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import('react-dom/client');
const require = createRequire(import.meta.url);
const src = path.resolve(import.meta.dirname, '../..');

// Compile the real TSX with the project's TypeScript dependency. Only external
// boundaries are replaced; hooks, effects, DOM events and cleanup are real React.
export function loadSource(relativePath, mocks = {}) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const source = readFileSync(file, 'utf8').replace('import.meta.env.VITE_API_URL', 'undefined');
    const compiled = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2023,
      esModuleInterop: true,
    }, fileName: file }).outputText;
    const module = { exports: {} };
    cache.set(file, module.exports);
    const localRequire = (name) => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name.startsWith('@/')) {
        const base = path.join(src, name.slice(2));
        let file;
        for (const ext of ['.tsx', '.ts']) {
          try { readFileSync(base + ext); file = base + ext; break; } catch { /* next extension */ }
        }
        if (!file) throw new Error(`Missing source module ${name}`);
        return load(file);
      }
      return require(name);
    };
    new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
    return module.exports;
  }
  return load(path.join(src, relativePath));
}

export function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
export function apiError(status) {
  return { isAxiosError: true, response: status ? { status } : undefined };
}
export async function render(Component, props = {}, { strict = false } = {}) {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const update = async (nextProps = props) => {
    await act(async () => {
      const element = React.createElement(Component, nextProps);
      root.render(strict ? React.createElement(React.StrictMode, null, element) : element);
    });
  };
  await update();
  let unmounted = false;
  return {
    container, update,
    async unmount() {
      if (unmounted) return;
      unmounted = true;
      await act(async () => root.unmount());
      container.remove();
    },
  };
}
export async function event(element, type, time) {
  await act(async () => {
    if (time !== undefined) element.currentTime = time;
    element.dispatchEvent(new window.Event(type, { bubbles: true }));
  });
}
export { act, React };
