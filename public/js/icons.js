const shapes = {
  speedcart:
    '<path d="M2 4h5l3.3 13H25M8.3 7h19l-3 7H10M1 9h4M0 13h5M3 17h3"/><circle cx="12" cy="21" r="1.4"/><circle cx="23" cy="21" r="1.4"/>',
  cart: '<path d="M2 3h3l3 13h12M6 6h16l-2.1 7H8"/><circle cx="9" cy="20" r="1"/><circle cx="19" cy="20" r="1"/>',
  cross:
    '<circle cx="12" cy="12" r="7.5"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="2"/>',
  play: '<path d="m7 4 12 8-12 8z"/>',
  playfill: '<path d="m6 3 14 9-14 9z" fill="currentColor" stroke="none"/>',
  arrow: '<path d="M3 12h17m-6-7 7 7-7 7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  volume:
    '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  settings:
    '<path d="m10 2 4 0 .6 2.6 2 .9 2.4-1.1 2 3.4-2 1.8.2 2.5 1.8 1.8-1.8 3.4-2.7-.6-2.1 1.2L14 21h-4l-.7-2.5-2.1-1.2-2.5.7-2-3.5 1.9-1.7v-2.5l-2-1.8 2-3.5 2.6.9 2.1-1.1z"/><circle cx="12" cy="11.7" r="3.2"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2z"/>',
  clock: '<circle cx="12" cy="13" r="8.2"/><path d="M12 9v5l3 1M9 2h6"/>',
  people:
    '<circle cx="9" cy="8" r="3"/><path d="M3 19v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m1 2q4 0 4 5"/>',
  sliders:
    '<path d="M2 7h5m5 0h10M2 17h11m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  location:
    '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.6"/>',
  expand: '<path d="M14 4h6v6m-1-5-6 6M10 20H4v-6m1 5 6-6"/>',
  x: '<path d="m5 5 14 14M5 19 19 5"/>',
  bag: '<path d="M4 7h16l1 14H3zM8 9V6a4 4 0 0 1 8 0v3"/>',
  bolt: '<path d="m14 2-9 12h6l-1 8 9-13h-6z"/>',
  heart: '<path d="M3 11h4l2-7 5 15 2-8h5"/>',
  box: '<path d="m3 7 9-5 9 5v11l-9 4-9-4zm0 0 9 5 9-5M12 12v10M8 4l9 5"/>',
  pause: '<path d="M8 4v16m8-16v16" stroke-width="4"/>',
  trophy:
    '<path d="M7 3h10v5c0 8-10 8-10 0zM7 5H3c0 6 2 7 5 7m9-7h4c0 6-2 7-5 7m-4 2v5m-5 2h10"/>',
  map: '<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zm7-3v15m6-12v15"/>',
  hand: '<path d="M6 13V6c0-2 3-2 3 0v6-8c0-2 3-2 3 0v8-9c0-2 3-2 3 0v9-7c0-2 3-2 3 0v8l2-3c2-2 4 0 3 2l-5 8H9l-6-7c-1-2 1-4 3-1z"/>',
  shield: '<path d="m12 2 8 3v7q0 6-8 10-8-4-8-10V5z"/>',
  wrench:
    '<path d="M14 4a6 6 0 0 0-7 8l-5 6 3 3 6-6a6 6 0 0 0 8-8l-4 4-3-3z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  flag: '<path d="M5 22V3c5-3 9 4 15 0v10c-5 3-10-3-15 0"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M6 14h1m3 0h6"/>',
}
export function icon(n) {
  return (
    '<svg viewBox="' +
    (n === 'speedcart' ? '0 0 29 24' : '0 0 24 24') +
    '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (shapes[n] || '') +
    '</svg>'
  )
}
export function icons(root = document) {
  root
    .querySelectorAll('[data-icon]')
    .forEach((el) => (el.innerHTML = icon(el.dataset.icon)))
}
