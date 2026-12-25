// tests/test-ux-controls.mjs
// Automated verification for Keyboard Shortcuts Manager, Cursor-Centered Zoom Math & MOBA Camera Pan/Zoom

import assert from 'node:assert/strict';
import {
  classifyShortcutEvent,
  isEditableTarget,
  getShortcutCatalog,
  dispatchUxAction,
  subscribeUxAction,
} from '../src/domain/shortcutsManager.ts';
import {
  computeCursorCenteredScrollZoom,
  normalizeWheelDelta,
  wheelDeltaToZoomFactor,
} from '../src/hooks/useViewportWheelPanZoom.ts';
import {
  clampCameraToMap,
  computeCameraZoomAtPoint,
  MOBA_MIN_ZOOM,
  MOBA_MAX_ZOOM,
} from '../src/game/rendering/mobaRenderer.ts';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('=== UX Controls, Shortcuts & Camera Zoom/Pan Verification ===');

test('isEditableTarget blocks INPUT, TEXTAREA, SELECT, contentEditable', () => {
  assert.equal(isEditableTarget({ tagName: 'INPUT' }), true);
  assert.equal(isEditableTarget({ tagName: 'textarea' }), true);
  assert.equal(isEditableTarget({ tagName: 'SELECT' }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV', getAttribute: () => 'true' }), true);
  assert.equal(isEditableTarget({ tagName: 'BUTTON', isContentEditable: false }), false);
  assert.equal(isEditableTarget(null), false);
});

test('classifyShortcutEvent maps core shortcuts accurately & blocks inside inputs', () => {
  assert.equal(classifyShortcutEvent({ key: 'z', ctrlKey: true }), 'UNDO');
  assert.equal(classifyShortcutEvent({ key: 'Z', metaKey: true, shiftKey: true }), 'REDO');
  assert.equal(classifyShortcutEvent({ key: 'y', ctrlKey: true }), 'REDO');
  assert.equal(classifyShortcutEvent({ key: 'c', ctrlKey: true }, { allowCopyWithSelection: true }), 'COPY');
  assert.equal(classifyShortcutEvent({ key: 'v', ctrlKey: true }), 'PASTE');
  assert.equal(classifyShortcutEvent({ key: 'd', ctrlKey: true }), 'DUPLICATE');
  assert.equal(classifyShortcutEvent({ key: 'Delete' }), 'DELETE');
  assert.equal(classifyShortcutEvent({ key: 'Backspace' }), 'DELETE');
  assert.equal(classifyShortcutEvent({ key: 'Escape' }), 'ESCAPE');
  assert.equal(classifyShortcutEvent({ key: '+', ctrlKey: true }), 'ZOOM_IN');
  assert.equal(classifyShortcutEvent({ key: '=', metaKey: true }), 'ZOOM_IN');
  assert.equal(classifyShortcutEvent({ key: '-', ctrlKey: true }), 'ZOOM_OUT');
  assert.equal(classifyShortcutEvent({ key: '0', ctrlKey: true }), 'ZOOM_RESET');
  assert.equal(classifyShortcutEvent({ key: 'k', ctrlKey: true }), 'OPEN_SEARCH');
  assert.equal(classifyShortcutEvent({ key: '/' }), 'OPEN_SEARCH');
  assert.equal(classifyShortcutEvent({ key: '?', shiftKey: true }), 'OPEN_SHORTCUTS');
  assert.equal(classifyShortcutEvent({ key: 'ArrowLeft' }), 'ARROW_LEFT');
  assert.equal(classifyShortcutEvent({ key: 'ArrowRight' }), 'ARROW_RIGHT');

  // Typing inside input must NOT trigger single-key shortcuts or Delete/Undo
  const inputTarget = { tagName: 'INPUT' };
  assert.equal(classifyShortcutEvent({ key: '/', target: inputTarget }), null);
  assert.equal(classifyShortcutEvent({ key: '?', shiftKey: true, target: inputTarget }), null);
  assert.equal(classifyShortcutEvent({ key: 'Delete', target: inputTarget }), null);
  assert.equal(classifyShortcutEvent({ key: 'z', ctrlKey: true, target: inputTarget }), null);
  // Escape & Ctrl+K still work cleanly from inputs
  assert.equal(classifyShortcutEvent({ key: 'Escape', target: inputTarget }), 'ESCAPE');
  assert.equal(classifyShortcutEvent({ key: 'k', ctrlKey: true, target: inputTarget }), 'OPEN_SEARCH');
});

test('dispatchUxAction invokes most specific subscriber first and cleans up properly', () => {
  const calls = [];
  const unsubOuter = subscribeUxAction((p) => {
    calls.push('outer');
    p.handled = true;
  });
  const unsubInner = subscribeUxAction((p) => {
    calls.push('inner');
    p.handled = true;
  });

  const handled = dispatchUxAction('UNDO', 'keyboard');
  assert.equal(handled, true);
  assert.deepEqual(calls, ['inner']);

  unsubInner();
  unsubOuter();
  assert.equal(dispatchUxAction('UNDO', 'keyboard'), false);
});

test('getShortcutCatalog covers Mouse/Trackpad, Navigation, Deck, and Combat', () => {
  const catalog = getShortcutCatalog();
  assert.equal(catalog.length, 4);
  assert.ok(catalog.every((g) => g.items.length >= 4));
});

test('computeCursorCenteredScrollZoom preserves content point under cursor', () => {
  const res = computeCursorCenteredScrollZoom({
    currentScale: 1.0,
    zoomMultiplier: 1.25,
    minScale: 0.65,
    maxScale: 1.5,
    scrollLeft: 200,
    scrollTop: 100,
    pointerOffsetX: 300,
    pointerOffsetY: 150,
  });
  assert.equal(res.nextScale, 1.25);
  // Before: content point = (500, 250) at scale 1.0 -> scaled = (625, 312.5)
  // After: nextScrollLeft + 300 = 625 => nextScrollLeft = 325
  assert.equal(Math.round(res.nextScrollLeft), 325);
  assert.equal(Math.round(res.nextScrollTop), 163);
});

test('MOBA computeCameraZoomAtPoint keeps world coordinate under cursor invariant', () => {
  const viewportWidth = 1280;
  const viewportHeight = 720;
  const cameraX = 1200;
  const cameraY = 1200;
  const screenX = 960;
  const screenY = 240;
  const oldZoom = 1.0;

  const worldBeforeX = (screenX - viewportWidth / 2) / oldZoom + cameraX;
  const worldBeforeY = (screenY - viewportHeight / 2) / oldZoom + cameraY;

  const res = computeCameraZoomAtPoint({
    cameraX,
    cameraY,
    zoom: oldZoom,
    zoomFactor: 1.5,
    screenX,
    screenY,
    viewportWidth,
    viewportHeight,
    mapWidth: 2400,
    mapHeight: 2400,
  });

  assert.equal(res.zoom, 1.5);
  const worldAfterX = (screenX - viewportWidth / 2) / res.zoom + res.camera.x;
  const worldAfterY = (screenY - viewportHeight / 2) / res.zoom + res.camera.y;

  assert.ok(Math.abs(worldAfterX - worldBeforeX) < 0.01);
  assert.ok(Math.abs(worldAfterY - worldBeforeY) < 0.01);
});

test('MOBA camera zoom & bounds clamping stay strictly inside map limits', () => {
  const minRes = computeCameraZoomAtPoint({
    cameraX: 100,
    cameraY: 100,
    zoom: 0.6,
    zoomFactor: 0.2,
    screenX: 100,
    screenY: 100,
    viewportWidth: 1280,
    viewportHeight: 720,
  });
  assert.equal(minRes.zoom, MOBA_MIN_ZOOM);

  const maxRes = computeCameraZoomAtPoint({
    cameraX: 1200,
    cameraY: 1200,
    zoom: 2.0,
    zoomFactor: 5.0,
    screenX: 640,
    screenY: 360,
    viewportWidth: 1280,
    viewportHeight: 720,
  });
  assert.equal(maxRes.zoom, MOBA_MAX_ZOOM);

  const clamped = clampCameraToMap(-5000, 99999, 1280, 720, 1.0, 2400, 2400);
  assert.equal(clamped.x, 640);
  assert.equal(clamped.y, 2400 - 360);
});

test('normalizeWheelDelta & wheelDeltaToZoomFactor handle line/pixel modes smoothly', () => {
  assert.equal(normalizeWheelDelta(3, 1), 96);
  assert.equal(normalizeWheelDelta(100, 0), 100);
  assert.ok(wheelDeltaToZoomFactor(-100, 0, false) > 1);
  assert.ok(wheelDeltaToZoomFactor(100, 0, false) < 1);
  assert.ok(wheelDeltaToZoomFactor(-20, 0, true) > 1);
});

console.log(`\nALL ${passed} UX CONTROLS TESTS PASSED!`);
