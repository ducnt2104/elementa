// src/hooks/useViewportWheelPanZoom.ts
// Smooth 60fps Mouse Wheel, Trackpad Pinch, Shift+Wheel Horizontal Scroll,
// and Middle-Click / Space+Left-Drag Panning Utilities (Zero memory leaks).

import { RefObject, useEffect, useState } from 'react';
import { isEditableTarget } from '../domain/shortcutsManager';

export interface CursorZoomResult {
  nextScale: number;
  nextScrollLeft: number;
  nextScrollTop: number;
}

/**
 * Pure mathematical helper for cursor-centered zoom inside a scrollable viewport.
 * Keeps the exact content point beneath `(pointerOffsetX, pointerOffsetY)` stationary.
 */
export function computeCursorCenteredScrollZoom(params: {
  currentScale: number;
  zoomMultiplier: number;
  minScale: number;
  maxScale: number;
  scrollLeft: number;
  scrollTop: number;
  pointerOffsetX: number;
  pointerOffsetY: number;
}): CursorZoomResult {
  const {
    currentScale,
    zoomMultiplier,
    minScale,
    maxScale,
    scrollLeft,
    scrollTop,
    pointerOffsetX,
    pointerOffsetY,
  } = params;

  const safeCurrent = Math.max(0.1, currentScale);
  const nextScale = Number(
    Math.min(maxScale, Math.max(minScale, safeCurrent * zoomMultiplier)).toFixed(3),
  );
  const ratio = nextScale / safeCurrent;

  const contentX = scrollLeft + pointerOffsetX;
  const contentY = scrollTop + pointerOffsetY;

  return {
    nextScale,
    nextScrollLeft: Math.max(0, contentX * ratio - pointerOffsetX),
    nextScrollTop: Math.max(0, contentY * ratio - pointerOffsetY),
  };
}

/**
 * Normalizes WheelEvent deltaY across pixel, line, and page delta modes.
 */
export function normalizeWheelDelta(delta: number, deltaMode: number): number {
  if (deltaMode === 1) return delta * 32; // DOM_DELTA_LINE
  if (deltaMode === 2) return delta * 400; // DOM_DELTA_PAGE
  return delta;
}

/**
 * Computes smooth zoom multiplier from wheel delta (handles both mouse wheel notches and fine trackpad pinch).
 */
export function wheelDeltaToZoomFactor(deltaY: number, deltaMode: number, isPinch: boolean): number {
  const px = normalizeWheelDelta(deltaY, deltaMode);
  const sensitivity = isPinch ? 0.008 : 0.0018;
  const clamped = Math.max(-240, Math.min(240, px));
  return Math.exp(-clamped * sensitivity);
}

/**
 * Finds the nearest horizontally scrollable container starting from `el`.
 */
export function findHorizontalScrollableAncestor(startEl: EventTarget | null): HTMLElement | null {
  let node = startEl instanceof HTMLElement ? startEl : null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.scrollWidth > node.clientWidth + 4) {
      const style = window.getComputedStyle(node);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return node;
      }
    }
    node = node.parentElement;
  }
  return null;
}

export interface UseScrollablePanZoomOptions {
  scale: number;
  minScale?: number;
  maxScale?: number;
  onScaleChange: (nextScale: number) => void;
  enabled?: boolean;
}

/**
 * Attaches smooth cursor-centered Ctrl/Cmd+Wheel zoom, Shift+Wheel horizontal scroll,
 * and Middle-Click / Space+Left-Drag panning to a scrollable container (e.g., Periodic Table).
 * Never blocks normal vertical page scroll or 2-finger trackpad scroll.
 */
export function useScrollablePanZoom(
  containerRef: RefObject<HTMLElement | null>,
  options: UseScrollablePanZoomOptions,
): { isSpaceHeld: boolean; isPanning: boolean } {
  const { scale, minScale = 0.65, maxScale = 1.5, onScaleChange, enabled = true } = options;
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled) return;

    let currentScale = scale;
    currentScale = scale;

    let spaceDown = false;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;
    let rafId: number | null = null;
    let pendingScrollLeft = 0;
    let pendingScrollTop = 0;

    const flushPanScroll = () => {
      rafId = null;
      el.scrollLeft = pendingScrollLeft;
      el.scrollTop = pendingScrollTop;
    };

    const onWheel = (e: WheelEvent) => {
      // 1. Ctrl/Cmd + Wheel OR Trackpad Pinch-to-Zoom -> Cursor-Centered Smooth Zoom
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        const rect = el.getBoundingClientRect();
        const pointerOffsetX = e.clientX - rect.left;
        const pointerOffsetY = e.clientY - rect.top;
        const factor = wheelDeltaToZoomFactor(e.deltaY, e.deltaMode, true);
        const result = computeCursorCenteredScrollZoom({
          currentScale,
          zoomMultiplier: factor,
          minScale,
          maxScale,
          scrollLeft: el.scrollLeft,
          scrollTop: el.scrollTop,
          pointerOffsetX,
          pointerOffsetY,
        });
        currentScale = result.nextScale;
        onScaleChange(result.nextScale);
        requestAnimationFrame(() => {
          el.scrollLeft = result.nextScrollLeft;
          el.scrollTop = result.nextScrollTop;
        });
        return;
      }

      // 2. Shift + Wheel -> Smooth Horizontal Scroll
      if (e.shiftKey) {
        const delta = normalizeWheelDelta(
          Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX,
          e.deltaMode,
        );
        if (Math.abs(delta) > 0 && el.scrollWidth > el.clientWidth + 2) {
          e.preventDefault();
          e.stopPropagation();
          el.scrollLeft += delta;
        }
      }
      // 3. Plain Wheel / 2-finger Trackpad Scroll -> DO NOT preventDefault so browser scrolling stays 100% native 60fps!
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isEditableTarget(e.target)) {
        if (!spaceDown) {
          spaceDown = true;
          setIsSpaceHeld(true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDown = false;
        setIsSpaceHeld(false);
        if (dragging) {
          dragging = false;
          setIsPanning(false);
        }
      }
    };

    const onWindowBlur = () => {
      spaceDown = false;
      dragging = false;
      setIsSpaceHeld(false);
      setIsPanning(false);
    };

    const onMouseDown = (e: MouseEvent) => {
      const isMiddle = e.button === 1;
      const isSpaceLeft = e.button === 0 && spaceDown;
      if (!isMiddle && !isSpaceLeft) return;

      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      setIsPanning(true);
      startX = e.clientX;
      startY = e.clientY;
      startScrollLeft = el.scrollLeft;
      startScrollTop = el.scrollTop;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!dragging) return;
      e.preventDefault();
      pendingScrollLeft = startScrollLeft - (e.clientX - startX);
      pendingScrollTop = startScrollTop - (e.clientY - startY);
      if (rafId === null) {
        rafId = requestAnimationFrame(flushPanScroll);
      }
    };

    const onMouseUp = () => {
      if (!dragging) return;
      dragging = false;
      setIsPanning(false);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [containerRef, scale, minScale, maxScale, onScaleChange, enabled]);

  return { isSpaceHeld, isPanning };
}
