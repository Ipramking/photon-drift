export function attachInputController({ canvas, onAction }) {
  // Track active touches independently by identifier for ultra-responsive mobile multi-touch
  const activeTouches = new Map();
  const DOUBLE_TAP_MS = 300;
  let lastTapAt = 0;
  // Swipe distance scales with the screen (about 5% of its short side), so a normal swipe
  // on a phone is one clear gesture, not a hair trigger.
  const swipeThreshold = () => Math.max(22, Math.min(42, Math.min(window.innerWidth, window.innerHeight) * 0.055));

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
    if (e.target && e.target.closest('button, .drawer-sheet, .fight-pad, .fp-editbar')) return;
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
        fired: new Set(),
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

      // One swipe = one move (owner feedback 2026-11-28: a long swipe used to jump two lanes).
      // Within one gesture only a NEW direction fires (left then up = dodge then jump), and it
      // needs a longer drag so the little flick as you lift your finger never fires.
      const base = swipeThreshold();
      const threshold = state.swiped ? base * 1.5 : base;
      if (adx >= threshold || ady >= threshold) {
        const dir = adx >= ady ? (dx > 0 ? 'right' : 'left') : (dy < 0 ? 'jump' : 'duckDown');
        if (!state.fired.has(dir)) {
          onAction(dir);
          state.fired.add(dir);
          state.swiped = true;
          state.lastDir = dir;
        }
        state.anchorX = t.clientX;
        state.anchorY = t.clientY;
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

      if (state.fired.has('duckDown')) {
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
