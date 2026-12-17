const paths = {
  music:
    'M9 17V5l12-3v12M9 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM21 14a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM9 9l12-3',
  spark: 'm10 3 2 7 7 2-7 2-2 7-2-7-7-2 7-2Zm9 0v5m-2.5-2.5h5m-3 11v4m-2-2h4',
  up: 'm6 15 6-6 6 6',
  sun: 'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
  house: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  steps: 'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
  map: 'M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3zM9 2v17M15 5v17',
  film: 'M3 3h18v18H3zM7 3v18M17 3v18M3 8h4m10 0h4M3 15h4m10 0h4M7 12h10',
  upload: 'M4 16v5h16v-5M12 16V3M6 9l6-6 6 6',
  brush: 'M8 13 19 2l3 3-11 11ZM8 13q-4 0-4 4 0 3-2 4 10 1 9-5',
  fill: 'M3 12l9-9 9 9-9 9zM3 12h18M4 2l8 9M21 17q-3 5 0 5t0-5',
  raise: 'M3 16v5h18v-5M12 16V3M6 9l6-6 6 6',
  lower: 'M3 16v5h18v-5M12 3v13M6 10l6 6 6-6',
  level: 'M3 9h18v6H3zM7 9v3m5-3v3m5-3v3M5 19h14',
  code: 'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  graph: 'M4 13V9m0 0h5V3H3v6h1zm5-3h4q3 0 3 3v6m-1 0h6v6h-6zM4 13q0 5 5 5h6',
  blocks: 'M3 8h6V6a3 3 0 0 1 6 0v2h5v5h-2a3 3 0 0 0 0 6h2v3H3v-6h2a2 2 0 0 0 0-4H3Z',
  cube: 'M12 2 2.8 7v10l9.2 5 9.2-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
  book: 'M12 6C8 3 4 4 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-2 0-6-1-10 2v14',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-13-3a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3.2v.1',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  new: 'M13 2H5v20h14V8l-6-6v6h6m-7 4v6m-3-3h6',
  open: 'M3 19V5h7l3 3h7v3M3 19h16l3-8H6z',
  save: 'M5 3h11l5 5v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5q0-2 2-2Zm3 0v6h8V3M7 21v-7h10v7',
  pencil: 'm4 16 13-13 4 4L8 20l-5 1ZM15 5l4 4',
  check: 'm4 13 5 5L20 6',
  play: 'M6 4v16l14-8z',
  stop: 'M5 5h14v14H5Z',
  pause: 'M6 5h3v14H6ZM15 5h3v14h-3Z',
  undo: 'M3 11 8 6m-5 5 5 5m-5-5h11q7 0 7 8',
  redo: 'm21 11-5-5m5 5-5 5m5-5H10q-7 0-7 8',
  center: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5m12-3a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  expand: 'M9 3H3v6m12-6h6v6m0 6v6h-6m-6 0H3v-6',
  shrink: 'M3 9h6V3m12 6h-6V3m0 18v-6h6M3 15h6v6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  close: 'M6 6l12 12M6 18 18 6',
  pointer: 'm4 3 16 8-7 2-3 8Z',
  move: 'M2 12h20m-3-3 3 3-3 3M5 9l-3 3 3 3M12 2v20M9 5l3-3 3 3m-6 14 3 3 3-3',
  rotate: 'M4 10a8.5 8.5 0 1 1 1 8m-1-8H2V4m2 6h4',
  grid: 'M2 18 9 3M8 21 15 6m-1 16 7-15M3 9l16 2M1 14l16 3M6 4l16 2',
  layers: 'm12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',
  copy: 'M9 9h12v12H9Zm6-4V3H3v12h2',
  trash: 'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7',
  eye: 'M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  hidden: 'M3 3 21 21M2 12q2-4 5-5m4-2q7-1 11 7l-3 4m-3 2q-8 3-14-6',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7Z',
  branch: 'M6 2v12q0 4 4 4h9m-3-3 3 3-3 3M6 11q0-5 6-5h7m-3-3 3 3-3 3',
  keys: 'M2 5h20v14H2Zm4 4h.3m3.6 0h.3m3.6 0h.3m3.6 0h.3M6 12h.3m3.6 0h.3m3.6 0h.3m3.6 0h.3M8 15h8',
  orbit: 'M9 4a9 9 0 1 1-5 5m14 4-6 4-6 2H3l-1-2q0-4 12-10 9-4 8 1l-2 3',
  camera: 'M3 6h12v12H3Zm12 4 6-4v12l-6-4',
  game: 'M8 6h8q4 0 5 6l1 5q0 5-6-1H8q-6 6-6 1l1-5q1-6 5-6Zm-3 5h5m-2.5-2.5v5m8-1h.1m2-3h.1',
  box: 'M4 4h16v16H4zm4 5h8m-8 6h8',
  vector: 'm4 20 15-15M4 4v16h16M12 5h7v7',
  math: 'M3 7h8M7 3v8m8-4h6M4 15l6 6m-6 0 6-6m5 1h6m-6 4h6',
  logic: 'M3 12 12 3l9 9-9 9Zm9-3v6',
  trophy: 'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10',
  library: 'M4 4v16M9 4v16m5-15 6 14',
  panel: 'M3 4h18v16H3ZM9 4v16',
  sliders: 'M3 6h3m5 0h10M3 17h10m5 0h3M6 4h5v4H6Zm7 11h5v4h-5z',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0ZM12 6v4',
  gem: 'm3 8 4-5h10l4 5-9 13Zm0 0h18m-9 13L9 8l3-5 3 5-3 13',
};
export function icon(name, size = 17) {
  const fill = ['play', 'stop', 'pause'].includes(name) ? 'currentColor' : 'none';
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="' +
    fill +
    '" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
export function paintIcons() {
  for (const el of document.querySelectorAll('[data-icon]'))
    el.innerHTML = icon(el.dataset.icon, el.dataset.size ?? 17);
}
