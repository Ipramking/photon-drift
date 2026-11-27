export function attachInputController({ canvas, onAction }) {
  // Track active touches independently by identifier for ultra-responsive mobile multi-touch
  const activeTouches = new Map();
  const SWIPE_THRESHOLD = 18;
  const DOUBLE_TAP_MS = 300;
  let lastTapAt = 0;
  const CHAIN_RESET_GAP = 14;

  function onKeyDown(e) {
    if (e.repeat) return;
    const code = e.code;

    if (code === 'ArrowLeft' || code === 'KeyA') {
      e.preventDefault();
      onAction('left');
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      e.preventDefault();
      onAction('right');
    } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') {
      e.preventDefault();
      onAction(code === 'Space' ? 'space' : 'jump');
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      e.preventDefault();
      onAction('duckDown');
    } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE' || code === 'KeyF') {
      e.preventDefault();
      onAction('phase');
    } else if (code === 'KeyP' || code === 'Escape') {
      e.preventDefault();
      onAction('pause');
    } else if (code === 'Enter') {
      e.preventDefault();
      onAction('confirm');
    } else if (code === 'KeyM') {
      e.preventDefault();
      onAction('mute');
    } else if (code === 'KeyB') {
      e.preventDefault();
      onAction('board');
    }
  }

  function onKeyUp(e) {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      onAction('duckUp');
    }
  }

  function onTouchStart(e) {
    if (e.target && e.target.closest('button, .drawer-sheet')) return;
    const now = performance.now();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      activeTouches.set(t.identifier, {
        anchorX: t.clientX,
        anchorY: t.clientY,
        startTime: now,
        moved: false,
        swiped: false,
        lastDir: null,
      });
    }
  }

  function onTouchMove(e) {
    if (activeTouches.size === 0) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const state = activeTouches.get(t.identifier);
      if (!state) continue;

      const dx = t.clientX - state.anchorX;
      const dy = t.clientY - state.anchorY;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);

      if (adx > 8 || ady > 8) state.moved = true;

      const threshold = state.swiped ? SWIPE_THRESHOLD + CHAIN_RESET_GAP : SWIPE_THRESHOLD;
      if (adx >= threshold || ady >= threshold) {
        const dir = adx >= ady ? (dx > 0 ? 'right' : 'left') : (dy < 0 ? 'jump' : 'duckDown');
        // Chained swipes without lifting: a new direction fires at once; the same
        // direction (left-left = two lanes) fires after a further deliberate drag.
        const sameDirReady = dir === state.lastDir && (adx >= SWIPE_THRESHOLD + CHAIN_RESET_GAP || ady >= SWIPE_THRESHOLD + CHAIN_RESET_GAP);
        if (!state.swiped || dir !== state.lastDir || sameDirReady) {
          onAction(dir);
          state.swiped = true;
          state.lastDir = dir;
          state.anchorX = t.clientX;
          state.anchorY = t.clientY;
        }
      }
    }
  }

  function onTouchEnd(e) {
    const now = performance.now();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const state = activeTouches.get(t.identifier);
      if (!state) continue;
      activeTouches.delete(t.identifier);

      if (state.lastDir === 'duckDown') {
        onAction('duckUp');
      }
      if (!state.moved && !state.swiped && now - state.startTime < 260) {
        onAction('phase');
        // Double-tap rides the Drift Board (the second tap's phase switch cancels the first).
        if (now - lastTapAt < DOUBLE_TAP_MS) {
          onAction('board');
          lastTapAt = 0;
        } else {
          lastTapAt = now;
        }
      }
    }
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: true });
  canvas.addEventListener('touchend', onTouchEnd, { passive: true });
  canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('touchstart', onTouchStart);
    canvas.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('touchend', onTouchEnd);
    canvas.removeEventListener('touchcancel', onTouchEnd);
  };
}
