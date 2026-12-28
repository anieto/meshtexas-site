/**
 * The location picker for repeaters and room servers: a map to click or drag
 * a pin on, a box that takes pasted coordinates, "use this computer's
 * location", and rounding. The map is only drawn when config.json has a
 * `map` section; without it the box and button still work.
 *
 * Leaflet is served from this site (vendor/leaflet), never a CDN, and only
 * loaded the first time the picker is shown. Map tiles come from the
 * configured tile server, which learns which area is being looked at.
 */

import { BASE } from './paths.js';
import {
  EXACT_DECIMALS, ROUNDED_DECIMALS, formatLatLon, locationWarning, parseLatLon, roundLatLon,
} from './location.js';

let leafletReady = null;
function loadLeaflet() {
  leafletReady ??= new Promise((resolve, reject) => {
    if (window.L) { resolve(window.L); return; }
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `${BASE}/vendor/leaflet/leaflet.css`;
    document.head.append(css);
    const script = document.createElement('script');
    script.src = `${BASE}/vendor/leaflet/leaflet.js`;
    script.onload = () => (window.L ? resolve(window.L) : reject(new Error('Leaflet did not load')));
    script.onerror = () => { leafletReady = null; reject(new Error('Leaflet did not load')); };
    document.head.append(script);
  });
  return leafletReady;
}

/**
 * root holds the markup from index.html (#location-field). Returns
 * { show(on), value() } where value() is { lat, lon } after rounding, or null.
 */
export function createLocationPicker(root, mapConfig, { onChange = () => {} } = {}) {
  const $ = (sel) => root.querySelector(sel);
  const input = $('#location-input');
  const error = $('#location-error');
  const warning = $('#location-warning');
  const rounding = $('#location-round');
  const mapEl = $('#location-map');
  const useHere = $('#btn-location-here');
  const clear = $('#btn-location-clear');
  const status = $('#location-status');

  let point = null; // exact, as picked; rounding is applied on the way out
  let map = null;
  let marker = null;

  const decimals = () => (rounding.checked ? ROUNDED_DECIMALS : EXACT_DECIMALS);

  function value() {
    return point ? roundLatLon(point, decimals()) : null;
  }

  function showMessages(err = '') {
    error.textContent = err;
    error.hidden = !err;
    const w = point ? locationWarning(point, mapConfig?.bounds) : '';
    warning.textContent = w;
    warning.hidden = !w;
    clear.hidden = !point;
  }

  function placeMarker(pan) {
    if (!map) return;
    const L = window.L;
    if (!point) {
      if (marker) { marker.remove(); marker = null; }
      return;
    }
    const at = [point.lat, point.lon];
    if (!marker) {
      marker = L.marker(at, { draggable: true, keyboard: true, title: 'Repeater location' }).addTo(map);
      marker.on('dragend', () => {
        const ll = marker.getLatLng();
        set({ lat: ll.lat, lon: ll.lng }, { pan: false });
      });
    } else {
      marker.setLatLng(at);
    }
    if (pan) map.setView(at, Math.max(map.getZoom(), 13));
  }

  /** The one way the point changes, from the map, the box or the button. */
  function set(next, { pan = true, fromInput = false } = {}) {
    point = next;
    // The map glows until there's a pin, then stops.
    root.classList.toggle('is-awaiting-pin', !point);
    if (!fromInput) input.value = point ? formatLatLon(value(), decimals()) : '';
    placeMarker(pan);
    showMessages();
    onChange();
  }

  input.addEventListener('change', () => {
    const parsed = parseLatLon(input.value);
    if (parsed.error !== undefined) {
      point = null;
      placeMarker(false);
      showMessages(parsed.error);
      onChange();
      return;
    }
    set(parsed, { fromInput: true });
  });

  rounding.addEventListener('change', () => {
    if (point) input.value = formatLatLon(value(), decimals());
    onChange();
  });

  clear.addEventListener('click', () => set(null, { pan: false }));

  if (!('geolocation' in navigator)) useHere.hidden = true;
  useHere.addEventListener('click', () => {
    status.textContent = 'Asking your browser for this computer\u2019s location\u2026';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        status.textContent = `Found, to within about ${Math.round(pos.coords.accuracy)} m. Drag the pin if the radio is somewhere else.`;
        set({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      },
      (err) => {
        status.textContent = err.code === err.PERMISSION_DENIED
          ? 'Location permission was declined. Click the map or paste coordinates instead.'
          : 'Could not get this computer\u2019s location. Click the map or paste coordinates instead.';
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });

  async function drawMap() {
    if (map || !mapConfig || !mapEl) return;
    try {
      const L = await loadLeaflet();
      mapEl.hidden = false;
      // Plain scrolling keeps moving the page. A trackpad pinch (and
      // Ctrl + scroll wheel) arrives as a wheel event with ctrlKey set:
      // that one zooms the map. Touch pinch is Leaflet's own touchZoom.
      // zoomSnap 0: pinch steps are tiny and would otherwise round away.
      map = L.map(mapEl, { scrollWheelZoom: false, zoomSnap: 0 }).setView(mapConfig.center, mapConfig.zoom);
      mapEl.addEventListener('wheel', (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault(); // otherwise the browser zooms the whole page
        const step = Math.max(-1, Math.min(1, -e.deltaY * 0.02));
        const zoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() + step));
        map.setZoomAround(map.mouseEventToContainerPoint(e), zoom, { animate: false });
      }, { passive: false });
      L.tileLayer(mapConfig.tiles, { maxZoom: 19, attribution: mapConfig.attribution }).addTo(map);
      map.on('click', (e) => set({ lat: e.latlng.lat, lon: e.latlng.lng }, { pan: false }));
      placeMarker(true);
      // The field may have been hidden while Leaflet measured it.
      setTimeout(() => map.invalidateSize(), 0);
    } catch {
      mapEl.hidden = true; // the box and button still work
    }
  }

  return {
    show(on) {
      root.hidden = !on;
      root.classList.toggle('is-awaiting-pin', on && !point);
      if (on) drawMap();
    },
    value,
    reset() { set(null, { pan: false }); status.textContent = ''; },
  };
}
