// Original interface glyphs, drawn on a common 24px grid.
const paths = {
  shield:
    '<path d="M12 2 3.9 5.3v6c0 5.1 4 8.5 8.1 10.6 4.1-2.1 8.1-5.5 8.1-10.6v-6Z"/><path d="m8.3 11.9 2.5 2.6 5.1-5.3"/>',
  group:
    '<circle cx="9.2" cy="7.2" r="3.55"/><path d="M2 20.3V19c0-3.6 3.4-5.3 7.2-5.3 3.9 0 7.2 1.7 7.2 5.3v1.3M16.3 4a3.6 3.6 0 0 1 0 6.8M18 14.1c2.5.5 4 2.2 4 4.9v1.3"/>',
  camera:
    '<path d="M3.7 7h3.5l1.7-3h6.2l1.7 3h3.5A1.7 1.7 0 0 1 22 8.7v9.6a1.7 1.7 0 0 1-1.7 1.7H3.7A1.7 1.7 0 0 1 2 18.3V8.7A1.7 1.7 0 0 1 3.7 7Z"/><circle cx="12" cy="13" r="4"/>',
  mute: '<path d="M11.5 4 6 8.3H2.6v7.4H6l5.5 4.3ZM16.5 9l5.5 6m0-6-5.5 6"/>',
  sound:
    '<path d="M11.5 4 6 8.3H2.6v7.4H6l5.5 4.3ZM15.1 8.5c2.6 2 2.6 5 0 7M18.5 5c4.5 4.2 4.5 9.8 0 14"/>',
  pause: '<path stroke-width="3.8" d="M8 5.4v13.2m8-13.2v13.2"/>',
  map: '<path d="m2 5.6 6.6-3 6.8 3 6.6-3v15.8l-6.6 3-6.8-3-6.6 3ZM8.6 2.6v15.8m6.8-12.8v15.8"/>',
  book: '<path d="M12 6.6Q7.6 3.1 2 5.2V19q5.6-2.1 10 1.3Q16.4 16.9 22 19V5.2q-5.6-2.1-10 1.4Zm0 0v13.7"/>',
  school: '<path d="M1.5 9 12 4l10.5 5L12 14Zm5 3v5.8q5.5 4.3 11 0V12m4.5-3v7"/>',
  belt: '<circle cx="10.7" cy="4.7" r="2.65"/><path d="M5.4 14.7V12a3.2 3.2 0 0 1 3.2-3.2h3.2m4 3.6v3.8M2 15.1l17.6 3.2M5.1 16.2 4 21.5m11.5-3.9.9 3.9M6.8 15.6 20.9 3.9"/>',
  down: '<path d="m6.5 9.5 5.5 5.3 5.5-5.3"/>',
  up: '<path d="M12 21V4m-7 7 7-7 7 7"/>',
  right: '<path d="M6 20v-8a4 4 0 0 1 4-4h10m-5-5 5 5-5 5"/>',
  left: '<path d="M18 20v-8a4 4 0 0 0-4-4H4m5-5L4 8l5 5"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9v.1"/>',
  alert:
    '<path d="m10.4 4.3-8 14A1.8 1.8 0 0 0 4 21h16a1.8 1.8 0 0 0 1.6-2.7l-8-14a1.83 1.83 0 0 0-3.2 0ZM12 10v4m0 3v.1"/>',
  flag: '<path d="M5 22V3.5c6-5 9 5 16 0v11c-7 5-10-5-16 0"/>',
  pin: '<path d="M20 10c0 6.2-8 12-8 12S4 16.2 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.65"/>',
  wheel:
    '<circle cx="12" cy="12" r="9.7"/><circle cx="12" cy="12" r="2.65"/><path d="M2.6 10H21m-11 2H3m11.5 0H21m-10 3-1.6 6m3.6-6 1.6 6"/>',
  settings:
    '<path d="M3 6h3m4 0h11M3 12h11m4 0h3M3 18h6m4 0h8"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="11" cy="18" r="2"/>',
  car: '<path d="M3.5 10.6 6 4.5h12l2.5 6.1M3.5 10.6h17l1.5 3.2V19H2v-5.2ZM4.5 21h2v-2h-2zm13 0h2v-2h-2zM5 15h2.6m8.8 0H19"/>',
  route:
    '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="6" r="3"/><path d="M9 18h8a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h8"/>',
  keyboard:
    '<rect x="1.5" y="5" width="21" height="14" rx="2"/><path d="M5.3 9h.1m3.3 0h.1m3.3 0h.1m3.3 0h.1m3.3 0h.1M5.3 12h.1m3.3 0h.1m3.3 0h.1m3.3 0h.1m3.3 0h.1M8 15.4h8"/>',
  park: '<rect x="3" y="2.8" width="18" height="18.4" rx="3"/><path d="M9.5 17V7h3a3.5 3.5 0 1 1 0 7h-3"/>',
  reset: '<path d="M3.4 5v5.9h5.9M3.8 10a8.5 8.5 0 1 1 1.3 7"/>',
  trophy:
    '<path d="M6 3h12v5c0 6-2.4 8.2-6 8.2S6 14 6 8Zm6 13.2V21m-4 0h8M6 5H2q0 7 5 7m11-7h4q0 7-5 7"/>',
  person: '<circle cx="14" cy="3.8" r="1.6"/><path d="m6 12 2-4 5-1 3 4 4 1m-8-4-2 6-5 7m5-7 5 2 1 5"/>',
  sun: '<circle cx="12" cy="12" r="4.4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>',
  play: '<path d="M6 3v18l15-9Z" fill="currentColor"/>',
  split: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 4v16"/>',
  globe:
    '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M2 12h20"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1"/>',
  light: '<path d="M3 8h6l3-3h4l5 4v6l-5 4h-4l-3-3H3Z"/>',
  tick: '<path stroke-width="2.6" d="m4.5 12 5 5 10-11"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.2"/><path d="M8 10.5V7.4a4 4 0 0 1 8 0v3.1"/>',
  siren:
    '<path d="M6.5 18v-5.5a5.5 5.5 0 0 1 11 0V18M4 18h16v3H4zM12 2v2.2M3.6 5.6l1.7 1.5m15.1-1.5-1.7 1.5M12 10.5v3.5"/>',
  star: '<path d="m12 2.6 2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.3l-5.9 3.2 1.3-6.5-4.9-4.6 6.6-.8Z"/>',
  gamepad:
    '<path d="M7.3 6h9.4a4.6 4.6 0 0 1 4.5 3.7l1 5.6a2.9 2.9 0 0 1-5 2.4L15.6 16H8.4l-1.6 1.7a2.9 2.9 0 0 1-5-2.4l1-5.6A4.6 4.6 0 0 1 7.3 6ZM7.5 9.5v4m-2-2h4"/><circle cx="15.5" cy="10.5" r=".9"/><circle cx="17.5" cy="12.8" r=".9"/>',
};
export const icon = (id, w = 20) =>
  '<svg aria-hidden="true" width="' +
  w +
  '" height="' +
  w +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
  (paths[id] || paths.info) +
  '</svg>';
export const logo = `<svg class="mark" aria-hidden="true" viewBox="0 0 54 38"><path d="M8 18a20.5 20.5 0 0 1 40.5 0H8ZM5.2 21H51l-2 4H3.3Zm-3 7h43.4L43 32H.2Zm5 7h29l-3.1 3H5Z" fill="currentColor"/><path d="M24 0 9 38h6L27 0Zm5 1 3 37h7Z" fill="#172432"/></svg><span class="wordmark">SUNLINE</span>`;
export const key = (k) => '<kbd>' + k + '</kbd>';
export const escapeHTML = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
