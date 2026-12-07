// Keep smaller originals readable without enlarging them beyond 1.5×.
export function fittedPhotoSize(width, height, availableWidth, availableHeight) {
  if (![width, height, availableWidth, availableHeight].every(value => Number.isFinite(value) && value > 0)) return null;
  const ratio = Math.min(1.5, availableWidth / width, availableHeight / height);
  return { width: width * ratio, height: height * ratio };
}
export function zoomPhoto(state, scale) {
  const next = Math.min(8, Math.max(0.1, scale));
  return next === 1 ? { scale: 1, x: 0, y: 0 } : { ...state, scale: next };
}
export function panPhoto(state, dx, dy, width, height, viewportWidth = width, viewportHeight = height) {
  const maxX = Math.max(0, (width * state.scale - viewportWidth) / 2);
  const maxY = Math.max(0, (height * state.scale - viewportHeight) / 2);
  return { ...state, x: Math.max(-maxX, Math.min(maxX, state.x + dx)), y: Math.max(-maxY, Math.min(maxY, state.y + dy)) };
}
export function createPhotoViewer(overlay) {
  const image = overlay.querySelector('img');
  const stage = overlay.querySelector('[data-photo-stage]');
  const caption = overlay.querySelector('[data-photo-caption]');
  const status = overlay.querySelector('[data-photo-zoom]');
  const original = overlay.querySelector('[data-photo-original]');
  const close = overlay.querySelector('[data-photo-close]');
  const minus = overlay.querySelector('[data-photo-out]');
  const plus = overlay.querySelector('[data-photo-in]');
  const fit = overlay.querySelector('[data-photo-fit]');
  const actualSize = overlay.querySelector('[data-photo-actual]');
  let fittedScale = 1;
  let state = { scale: 1, x: 0, y: 0 };
  let previousFocus, oldOverflow;
  const pointers = new Map();
  let previousGesture;
  function render() {
    image.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.scale / fittedScale})`;
    stage.style.cursor = image.naturalWidth * state.scale > stage.clientWidth || image.naturalHeight * state.scale > stage.clientHeight ? 'grab' : 'zoom-in';
    status.textContent = `${Math.round(state.scale * 100)}%`;
    status.setAttribute('aria-label', `Zoom: ${Math.round(state.scale * 100)}% of original image size`);
    minus.disabled = state.scale <= 0.1; plus.disabled = state.scale >= 8;
  }
  function zoom(scale) { state = panPhoto(zoomPhoto(state, scale), 0, 0, image.naturalWidth, image.naturalHeight, stage.clientWidth, stage.clientHeight); render(); }
  function sizePhoto() {
    if (overlay.hidden) return;
    const size = fittedPhotoSize(image.naturalWidth, image.naturalHeight, stage.clientWidth, stage.clientHeight);
    if (!size) return;
    fittedScale = size.width / image.naturalWidth;
    image.style.width = `${size.width}px`;
    image.style.height = `${size.height}px`;
  }
  function reset() { pointers.clear(); previousGesture = null; sizePhoto(); state = {scale: fittedScale, x: 0, y: 0}; render(); }
  image.addEventListener('load', () => { if (!overlay.hidden) reset(); });
  function hide() {
    if (overlay.hidden) return;
    overlay.hidden = true; image.removeAttribute('src'); original.removeAttribute('href');
    reset(); document.body.style.overflow = oldOverflow;
    previousFocus?.focus();
  }
  function show(src, text) {
    previousFocus = document.activeElement; oldOverflow = document.body.style.overflow;
    image.style.width = ''; image.style.height = '';
    reset(); image.src = src; image.alt = text; caption.textContent = text; original.href = src;
    overlay.hidden = false; document.body.style.overflow = 'hidden';
    if (image.complete) reset();
    close.focus();
  }
  plus.addEventListener('click', () => zoom(state.scale * 1.5));
  minus.addEventListener('click', () => zoom(state.scale / 1.5));
  fit.addEventListener('click', reset);
  actualSize.addEventListener('click', () => zoom(1)); close.addEventListener('click', hide);
  image.draggable = false;
  stage.addEventListener('dblclick', () => { if (Math.abs(state.scale - fittedScale) < 0.001) zoom(Math.max(1, fittedScale * 2)); else reset(); });
  stage.addEventListener('wheel', e => {
    e.preventDefault(); zoom(state.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
  }, { passive: false });
  function gesture() {
    const points = [...pointers.values()];
    const first = points[0];
    if (!first) return null;
    const second = points[1];
    return second ? { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2, distance: Math.hypot(first.x - second.x, first.y - second.y) } : { ...first, distance: 0 };
  }
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stage.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); previousGesture = gesture();
  });
  stage.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const current = gesture();
    if (previousGesture && current) {
      if (current.distance && previousGesture.distance) state = zoomPhoto(state, state.scale * current.distance / previousGesture.distance);
      state = panPhoto(state, current.x - previousGesture.x, current.y - previousGesture.y, image.naturalWidth, image.naturalHeight, stage.clientWidth, stage.clientHeight);
      render();
    }
    previousGesture = current;
  });
  function release(e) { pointers.delete(e.pointerId); previousGesture = gesture(); }
  stage.addEventListener('pointerup', release); stage.addEventListener('pointercancel', release);
  stage.addEventListener('lostpointercapture', release);
  document.addEventListener('keydown', e => {
    if (overlay.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); hide(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom(state.scale * 1.5); }
    else if (e.key === '-') { e.preventDefault(); zoom(state.scale / 1.5); }
    else if (e.key === '0') { e.preventDefault(); zoom(1); }
    else if (e.key === 'Tab') {
      const items = [...overlay.querySelectorAll('button:not(:disabled),a[href]')];
      const index = items.indexOf(document.activeElement);
      if (e.shiftKey && index <= 0) { e.preventDefault(); items.at(-1).focus(); }
      else if (!e.shiftKey && index === items.length - 1) { e.preventDefault(); items[0].focus(); }
    }
  });
  window.addEventListener('resize', () => { if (!overlay.hidden) reset(); });
  return { show, hide };
}
