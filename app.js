/* AK-47 pixel studio. A picture is a grid; each cell is one rifle, twice as wide as it is tall. */
(() => {
const $ = id => document.getElementById(id);
const CH = 0.5;                              /* cell height, in cell widths */

/* ---------- state ---------- */
let cols = 0, rows = 0, cells = new Uint8ClampedArray(0);
let source = null;                           /* canvas or image the grid was built from */
let look = 'tile', tool = 'move', brush = 3, color = [210, 122, 58];
let scale = 4, ox = 0, oy = 0;               /* screen px per cell width, and offset */
const undoStack = [], redoStack = [];

const view = $('view'), vg = view.getContext('2d');
const stage = $('stage');
const buf = document.createElement('canvas'), bg = buf.getContext('2d');
let bw = 16, bh = 8;                         /* cell size inside the overview buffer */

/* ---------- drawing one rifle pixel ---------- */
function drawCell(ctx, x, y, w, h, i, gap) {
  if (cells[i + 3] === 0) return;
  const [fill, kind] = RIFLE.tile(cells[i], cells[i + 1], cells[i + 2], look);
  ctx.fillStyle = `rgb(${fill})`;
  ctx.fillRect(x, y, w - gap, h - gap);
  const across = w * ctx.getTransform().a;         /* real pixels, to choose a sharp enough copy */
  ctx.drawImage(RIFLE.layer(kind, across), x, y, w - gap, h - gap);
}

/* the overview is put together byte by byte, which is far quicker for tens of thousands of rifles */
function compose(img, stride, x0, y0, i) {
  if (cells[i + 3] === 0) return;
  const [fill, kind] = RIFLE.tile(cells[i], cells[i + 1], cells[i + 2], look);
  const top = RIFLE.bytes(kind, bw, bh), d = img.data;
  for (let y = 0; y < bh; y++) {
    let o = ((y0 + y) * stride + x0) * 4, t = y * bw * 4;
    for (let x = 0; x < bw; x++, o += 4, t += 4) {
      const a = top[t + 3] / 255;
      d[o] = fill[0] + (top[t] - fill[0]) * a;
      d[o + 1] = fill[1] + (top[t + 1] - fill[1]) * a;
      d[o + 2] = fill[2] + (top[t + 2] - fill[2]) * a;
      d[o + 3] = 255;
    }
  }
}
function rebuildBuffer() {
  const n = cols * rows;
  bw = n * 128 <= 14e6 ? 16 : n * 72 <= 14e6 ? 12 : 8;
  bh = bw / 2;
  buf.width = cols * bw; buf.height = rows * bh;
  const img = bg.createImageData(buf.width, buf.height);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      compose(img, buf.width, c * bw, r * bh, (r * cols + c) * 4);
  bg.putImageData(img, 0, 0);
  markShelf();
}
function refreshCell(c, r) {
  const img = bg.createImageData(bw, bh);
  compose(img, bw, 0, 0, (r * cols + c) * 4);
  bg.putImageData(img, c * bw, r * bh);
}

/* ---------- screen ---------- */
let queued = false;
function redraw() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; paintView(); });
}
function paintView() {
  const dpr = window.devicePixelRatio || 1;
  const W = view.clientWidth, H = view.clientHeight;
  if (view.width !== Math.round(W * dpr) || view.height !== Math.round(H * dpr)) {
    view.width = Math.round(W * dpr); view.height = Math.round(H * dpr);
  }
  vg.setTransform(dpr, 0, 0, dpr, 0, 0);
  vg.fillStyle = '#0d0f11';
  vg.fillRect(0, 0, W, H);
  const w = cols * scale, h = rows * scale * CH;
  vg.strokeStyle = '#343b42';
  vg.strokeRect(ox - 0.5, oy - 0.5, w + 1, h + 1);

  if (scale * dpr <= bw * 1.6) {
    vg.imageSmoothingEnabled = true;
    vg.imageSmoothingQuality = 'high';
    vg.drawImage(buf, ox, oy, w, h);
  } else {                                    /* close up: draw each rifle sharp */
    const c0 = Math.max(0, Math.floor(-ox / scale)), c1 = Math.min(cols, Math.ceil((W - ox) / scale));
    const r0 = Math.max(0, Math.floor(-oy / (scale * CH))), r1 = Math.min(rows, Math.ceil((H - oy) / (scale * CH)));
    const gap = scale > 40 ? 1 : 0;
    for (let r = r0; r < r1; r++)
      for (let c = c0; c < c1; c++)
        drawCell(vg, ox + c * scale, oy + r * scale * CH, scale + 0.3, scale * CH + 0.3, (r * cols + c) * 4, gap);
  }
  if (hover && (tool === 'brush' || tool === 'erase')) {
    vg.strokeStyle = 'rgba(255,255,255,.85)';
    vg.lineWidth = 1.5;
    vg.beginPath();
    vg.arc(hover[0], hover[1], Math.max(0.5, brush / 2) * scale, 0, Math.PI * 2);
    vg.stroke();
  }
}

const minScale = () => Math.min(view.clientWidth / cols, view.clientHeight / (rows * CH)) * 0.5;
function zoomAt(x, y, factor) {
  const next = Math.min(420, Math.max(minScale(), scale * factor));
  ox = x - (x - ox) * next / scale;
  oy = y - (y - oy) * next / scale;
  scale = next;
  clampView(); redraw(); describe();
}
function clampView() {
  const W = view.clientWidth, H = view.clientHeight, m = 60;
  ox = Math.min(W - m, Math.max(m - cols * scale, ox));
  oy = Math.min(H - m, Math.max(m - rows * scale * CH, oy));
}
function fit() {
  const W = view.clientWidth, H = view.clientHeight;
  scale = Math.min((W - 40) / cols, (H - 90) / (rows * CH));
  ox = (W - cols * scale) / 2;
  oy = (H - rows * scale * CH) / 2;
  redraw(); describe();
}
function closeUp() {
  if (!cols) return;
  /* for a gallery picture, fly to its most striking detail; otherwise to the middle of the view */
  const W = view.clientWidth, H = view.clientHeight;
  let cx = (W / 2 - ox) / scale, cy = (H / 2 - oy) / scale;
  const spot = GALLERY.find(g => g.id === source?.pic);
  if (spot) { cx = cols * spot.fx; cy = rows * CH * spot.fy; }
  const to = Math.max(30, Math.min(46, W / 22));
  const from = scale, fx = (W / 2 - ox) / scale, fy = (H / 2 - oy) / scale;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t0 = performance.now();
  const step = now => {
    const t = still ? 1 : Math.min(1, (now - t0) / 1100);
    const e = t * t * (3 - 2 * t);
    const pan = 1 - Math.pow(1 - t, 4);
    scale = from * Math.pow(to / from, e);
    ox = W / 2 - (fx + (cx - fx) * pan) * scale;
    oy = H / 2 - (fy + (cy - fy) * pan) * scale;
    redraw(); describe();
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

let note = '', noteTimer = 0;
function describe() {
  if (!cols) return;
  let count = 0;
  for (let i = 3; i < cells.length; i += 4) if (cells[i]) count++;
  $('status').textContent = note || `${count.toLocaleString()} rifles · ${cols} × ${rows} · ${scale < 14 ? 'scroll or pinch to zoom in' : 'each pixel is one AK-47'}`;
}
function say(text, ms = 3500) {
  note = text; $('status').textContent = text;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note = ''; describe(); }, ms);
}

/* ---------- history: each step is the whole picture before the change ---------- */
const snapshot = () => ({ cols, rows, cells: cells.slice(), source });
function remember(state = snapshot()) {
  undoStack.push(state);
  if (undoStack.length > 30) undoStack.shift();
  redoStack.length = 0;
  buttons();
}
function restore(s) {
  const resized = s.cols !== cols || s.rows !== rows;
  cols = s.cols; rows = s.rows; cells = s.cells.slice(); source = s.source;
  rebuildBuffer();
  resized ? fit() : (redraw(), describe());
  save();
}
function undo() { if (!undoStack.length) return; redoStack.push(snapshot()); restore(undoStack.pop()); buttons(); }
function redo() { if (!redoStack.length) return; undoStack.push(snapshot()); restore(redoStack.pop()); buttons(); }
function buttons() { $('bUndo').disabled = !undoStack.length; $('bRedo').disabled = !redoStack.length; }

/* ---------- building grids ---------- */
function fromSource(src, across) {
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  let c = across, r = Math.max(1, Math.round(across * sh / sw / CH));
  if (r > 520) { c = Math.max(1, Math.round(c * 520 / r)); r = 520; }
  /* halve repeatedly so fine detail averages instead of aliasing */
  let step = src, w = sw, h = sh;
  while (w > c * 2 && h > r * 2) {
    const n = document.createElement('canvas');
    n.width = w = Math.ceil(w / 2); n.height = h = Math.ceil(h / 2);
    n.getContext('2d').drawImage(step, 0, 0, w, h);
    step = n;
  }
  const t = document.createElement('canvas');
  t.width = c; t.height = r;
  const tg = t.getContext('2d', { willReadFrequently: true });
  tg.imageSmoothingQuality = 'high';
  tg.drawImage(step, 0, 0, c, r);
  const data = tg.getImageData(0, 0, c, r).data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 100) { data[i + 3] = 0; continue; }
    data[i + 3] = 255;
  }
  cols = c; rows = r; cells = data; source = src;
  rebuildBuffer();
}

/* the ten pictures; focus is where "See the rifles" flies to, as a share of width and height */
const GALLERY = [
  ['kitten', 'Kitten', 352 / 900, 0.438],
  ['cow', 'Cow', 0.51, 0.49],
  ['panda', 'Panda', 346 / 900, 0.438],
  ['fox', 'Fox', 346 / 900, 0.462],
  ['owl', 'Owl', 337 / 900, 0.37],
  ['macaw', 'Macaw', 438 / 900, 0.292],
  ['butterfly', 'Butterfly', 0.85, 0.15],
  ['penguin', 'Penguin', 388 / 900, 0.215],
  ['sunset', 'Sunset', 640 / 1200, 430 / 900],
  ['saturn', 'Saturn', 0.6, 0.45]
].map(([id, name, fx, fy]) => ({ id, name, fx, fy }));
const made = {};
const KEEP = 8, MINE = 'ak47-pixel-studio-photos';
let mine = [];                               /* your photos, newest first */
try { mine = (JSON.parse(localStorage.getItem(MINE)) || []).filter(p => /^my-/.test(p.id) && /^data:image\//.test(p.url)); }
catch { /* nothing saved, or storage is blocked */ }
function storeMine() {
  try { localStorage.setItem(MINE, JSON.stringify(mine)); return true; } catch { return false; }
}
async function picture(id) {
  if (made[id]) return made[id];
  let p;
  if (id.startsWith('my-')) { p = new Image(); p.src = mine.find(m => m.id === id).url; await p.decode(); }
  else if (id === 'cow') { p = new Image(); p.src = COW_PHOTO; await p.decode(); }
  else p = id === 'kitten' ? paintCat() : PAINTINGS[id]();
  p.pic = id;
  return made[id] = p;
}
let choosing = 0;
async function choose(id) {
  const turn = ++choosing;
  if (!made[id] && !id.startsWith('my-')) say(`Painting the ${id}…`);
  await new Promise(r => setTimeout(r, 30));        /* let the message show first */
  const src = await picture(id);
  if (turn !== choosing) return;                    /* another picture was picked meanwhile */
  remember();
  fromSource(src, +$('detail').value);
  note = '';
  setTool('move'); fit(); save();
}
function markShelf() {
  for (const b of $('shelf').querySelectorAll('[data-id]')) b.setAttribute('aria-pressed', b.dataset.id === source?.pic);
}

/* ---------- saving your picture in this browser ---------- */
const KEY = 'ak47-pixel-studio-v1';
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      let s = '';
      for (let i = 0; i < cells.length; i += 8192) s += String.fromCharCode.apply(null, cells.subarray(i, i + 8192));
      localStorage.setItem(KEY, JSON.stringify({ cols, rows, look, pic: source?.pic, data: btoa(s) }));
    } catch { /* storage full or blocked: the picture just is not kept */ }
  }, 700);
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    const raw = atob(s.data);
    if (raw.length !== s.cols * s.rows * 4) return false;
    cols = s.cols; rows = s.rows;
    cells = Uint8ClampedArray.from(raw, ch => ch.charCodeAt(0));
    look = s.look === 'bare' ? 'bare' : 'tile';
    const pic = s.pic || (s.cat ? 'kitten' : null);   /* "cat" is how the first version saved it */
    source = [...GALLERY, ...mine].some(g => g.id === pic) ? { pic, saved: true } : null;
    return true;
  } catch { return false; }
}

/* ---------- painting ---------- */
const cellAt = (x, y) => [Math.floor((x - ox) / scale), Math.floor((y - oy) / (scale * CH))];
function setCell(c, r, rgba) {
  if (c < 0 || r < 0 || c >= cols || r >= rows) return;
  const i = (r * cols + c) * 4;
  if (cells[i] === rgba[0] && cells[i + 1] === rgba[1] && cells[i + 2] === rgba[2] && cells[i + 3] === rgba[3]) return;
  cells.set(rgba, i);
  refreshCell(c, r);
}
function dab(x, y) {                          /* a round brush on screen */
  const px = (x - ox) / scale, py = (y - oy) / scale;
  const rad = brush / 2;
  const rgba = tool === 'erase' ? [0, 0, 0, 0] : [...color, 255];
  if (brush === 1) { const [c, r] = cellAt(x, y); setCell(c, r, rgba); return; }
  for (let r = Math.floor((py - rad) / CH); r <= Math.ceil((py + rad) / CH); r++)
    for (let c = Math.floor(px - rad); c <= Math.ceil(px + rad); c++)
      if (Math.hypot(c + 0.5 - px, (r + 0.5) * CH - py) <= rad) setCell(c, r, rgba);
}
function line(a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(1, scale * 0.3)));
  for (let i = 1; i <= n; i++) dab(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
}
function fill(c, r) {
  if (c < 0 || r < 0 || c >= cols || r >= rows) return;
  const i0 = (r * cols + c) * 4;
  const t = cells.slice(i0, i0 + 4);
  const rgba = [...color, 255];
  /* photos have many close shades, so fill takes near colours too */
  const near = i => t[3] === 0 ? cells[i + 3] === 0 :
    cells[i + 3] !== 0 && Math.abs(cells[i] - t[0]) + Math.abs(cells[i + 1] - t[1]) + Math.abs(cells[i + 2] - t[2]) <= 48;
  const seen = new Uint8Array(cols * rows), todo = [r * cols + c];
  seen[todo[0]] = 1;
  remember();
  while (todo.length) {
    const k = todo.pop(), x = k % cols, y = (k / cols) | 0;
    if (!near(k * 4)) continue;
    setCell(x, y, rgba);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const nk = ny * cols + nx;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[nk]) { seen[nk] = 1; todo.push(nk); }
    }
  }
  redraw(); describe(); save();
}
function pick(c, r) {
  if (c < 0 || r < 0 || c >= cols || r >= rows) return;
  const i = (r * cols + c) * 4;
  if (!cells[i + 3]) return say('That spot is empty, so there is no colour to take.');
  setColor([cells[i], cells[i + 1], cells[i + 2]]);
  setTool('brush');
}

/* ---------- pointer, wheel, keys ---------- */
const pointers = new Map();
let stroke = null, panFrom = null, pinch = null, hover = null, space = false;
const local = e => { const b = view.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };

view.addEventListener('pointerdown', e => {
  view.focus({ preventScroll: true });
  view.setPointerCapture(e.pointerId);
  const p = local(e);
  pointers.set(e.pointerId, p);
  if (pointers.size === 2) {                  /* second finger: stop painting, start pinching */
    if (stroke) finishStroke();
    panFrom = null;
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
    return;
  }
  if (e.button === 1 || e.button === 2 || space || tool === 'move') {
    panFrom = p; view.classList.add('drag'); return;
  }
  if (tool === 'fill') return fill(...cellAt(...p));
  if (tool === 'pick') return pick(...cellAt(...p));
  stroke = { before: snapshot(), last: p };
  dab(...p); redraw();
});
view.addEventListener('pointermove', e => {
  const p = local(e);
  hover = e.pointerType === 'mouse' ? p : null;
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
  if (pinch && pointers.size >= 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ox += m[0] - pinch.m[0]; oy += m[1] - pinch.m[1];
    zoomAt(m[0], m[1], d / (pinch.d || d));
    pinch = { d, m };
  } else if (panFrom) {
    ox += p[0] - panFrom[0]; oy += p[1] - panFrom[1];
    panFrom = p; clampView();
  } else if (stroke) {
    line(stroke.last, p); stroke.last = p;
  }
  redraw();
});
function finishStroke() {
  const before = stroke.before;
  stroke = null;
  if (before.cells.some((v, i) => v !== cells[i])) { remember(before); describe(); save(); }
}
function lift(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  panFrom = null;
  view.classList.remove('drag');
  if (stroke) finishStroke();
}
view.addEventListener('pointerup', lift);
view.addEventListener('pointercancel', lift);
view.addEventListener('pointerleave', () => { hover = null; redraw(); });
view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('wheel', e => {
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 33 : 1;
  zoomAt(...local(e), Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0018)));
}, { passive: false });
view.addEventListener('dblclick', e => { if (tool === 'move') zoomAt(...local(e), 2.5); });

addEventListener('keydown', e => {
  if (e.target.matches('input,select')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const map = { h: 'move', b: 'brush', e: 'erase', f: 'fill', i: 'pick' };
  if (map[k]) setTool(map[k]);
  const W = view.clientWidth / 2, H = view.clientHeight / 2;
  if (k === '+' || k === '=') zoomAt(W, H, 1.4);
  if (k === '-') zoomAt(W, H, 1 / 1.4);
  if (k === '0') fit();
  if (k === ' ' && e.target === view) { space = true; e.preventDefault(); }
  const arrows = { arrowleft: [1, 0], arrowright: [-1, 0], arrowup: [0, 1], arrowdown: [0, -1] };
  if (arrows[k] && e.target === view) { ox += arrows[k][0] * 60; oy += arrows[k][1] * 60; clampView(); redraw(); e.preventDefault(); }
});
addEventListener('keyup', e => { if (e.key === ' ') space = false; });

/* ---------- controls ---------- */
function setTool(t) {
  tool = t;
  for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.tool === t);
  view.classList.toggle('paint', t !== 'move');
  redraw();
}
$('tools').addEventListener('click', e => { if (e.target.dataset.tool) setTool(e.target.dataset.tool); });

const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
function setColor(c) {
  color = c;
  $('color').value = hex(c);
  for (const b of $('swatches').children) b.setAttribute('aria-pressed', b.dataset.hex === hex(c));
  drawPreview();
}
function drawPreview() {
  const p = $('preview').getContext('2d');
  const keep = cells;
  cells = new Uint8ClampedArray([...color, 255]);
  p.clearRect(0, 0, 400, 200);
  drawCell(p, 0, 0, 400, 200, 0, 0);
  cells = keep;
}
['#000000', '#ffffff', '#8d949b', '#5b3a22', '#c08a5c', '#f1d3b3',
 '#d7263d', '#f46036', '#d27a3a', '#ffc914', '#f7ef99', '#9bc53d',
 '#2e7d32', '#1b998b', '#4fc3f7', '#1565c0', '#1a237e', '#6a1b9a',
 '#c2185b', '#ff8fab'].forEach(h => {
  const b = document.createElement('button');
  b.style.background = h; b.dataset.hex = h; b.title = h;
  b.setAttribute('aria-label', 'Colour ' + h);
  b.addEventListener('click', () => { setColor([1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))); if (tool !== 'fill') setTool('brush'); });
  $('swatches').appendChild(b);
});
$('color').addEventListener('input', e => {
  setColor([1, 3, 5].map(i => parseInt(e.target.value.slice(i, i + 2), 16)));
  if (tool !== 'fill') setTool('brush');
});
$('size').addEventListener('input', e => { brush = +e.target.value; $('sizeOut').textContent = brush; redraw(); });

function setLook(l) {
  look = l;
  for (const b of $('looks').children) b.setAttribute('aria-pressed', b.dataset.look === l);
  rebuildBuffer(); redraw(); drawPreview(); save();
}
$('looks').addEventListener('click', e => { if (e.target.dataset.look) setLook(e.target.dataset.look); });

$('detail').addEventListener('input', e => { $('detailOut').textContent = e.target.value; });
$('detail').addEventListener('change', async e => {
  if (!source) return say('This setting applies to a picture or photo. Pick one to use it.');
  const src = source.saved ? await picture(source.pic) : source;
  remember();
  fromSource(src, +e.target.value);
  fit(); save();
  say('Rebuilt from the picture. Undo brings back your painted version.');
});
$('blank').addEventListener('change', e => {
  const c = +e.target.value;
  e.target.value = '';
  if (!c) return;
  remember();
  cols = c; rows = c * 2;
  cells = new Uint8ClampedArray(cols * rows * 4);
  source = null;
  for (let i = 0; i < cells.length; i += 4) cells.set([236, 230, 218, 255], i);
  rebuildBuffer(); fit(); setTool('brush'); save();
  say('Blank canvas ready. Pick a colour and drag to paint rifles.');
});
function el(tag, props, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
function card(id, label, thumb) {
  const b = el('button', { type: 'button' }, el('img', { src: thumb, alt: '' }), label);
  b.dataset.id = id;
  b.addEventListener('click', () => choose(id));
  return b;
}
function renderShelf() {
  const shelf = $('shelf');
  shelf.textContent = '';
  const add = el('button', { type: 'button', id: 'bPhoto', className: 'add', title: 'Choose photos. You can also drop or paste them onto the page.' },
    el('span', { className: 'plus', textContent: '+' }), 'Your photo');
  add.addEventListener('click', () => $('file').click());
  shelf.append(add);
  mine.forEach((p, i) => {
    const name = `Photo ${mine.length - i}`;
    const del = el('button', { type: 'button', className: 'del', textContent: '×', title: `Remove ${name}` });
    del.setAttribute('aria-label', `Remove ${name}`);
    del.addEventListener('click', () => removePhoto(p.id));
    shelf.append(el('div', { className: 'mine' }, card(p.id, name, p.url), del));
  });
  for (const item of GALLERY) shelf.append(card(item.id, item.name, THUMBS[item.id]));
  markShelf();
}
function removePhoto(id) {
  mine = mine.filter(p => p.id !== id);
  delete made[id];
  if (source?.pic === id && source.saved) source = null;
  storeMine(); renderShelf();
  say('Photo removed from the row. The file on your device is not touched.');
}

/* ---------- your own photos ---------- */
function readImage(file) {
  return new Promise((done, fail) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); done(img); };
    img.onerror = () => { URL.revokeObjectURL(url); fail(); };
    img.src = url;
  });
}
/* a copy at most 900 pixels on its long side: plenty for the mosaic, small enough to keep */
function shrink(img) {
  let step = img, w = img.naturalWidth, h = img.naturalHeight;
  const k = Math.min(1, 900 / Math.max(w, h));
  const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
  while (w > tw * 2) {
    const half = el('canvas', { width: w = Math.ceil(w / 2), height: h = Math.ceil(h / 2) });
    half.getContext('2d').drawImage(step, 0, 0, w, h);
    step = half;
  }
  const out = el('canvas', { width: tw, height: th });
  const g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(step, 0, 0, tw, th);
  return out;
}
async function openImages(list) {
  const files = [...list].filter(f => f.type.startsWith('image/')).slice(0, KEEP);
  if (!files.length) return say('That file is not an image. Choose a JPG, PNG or WebP.');
  say(files.length > 1 ? `Turning ${files.length} photos into rifles…` : 'Turning your photo into rifles…');
  const added = [];
  for (const file of files) {
    try {
      const small = shrink(await readImage(file));
      const id = `my-${Date.now().toString(36)}-${added.length}`;
      small.pic = id;
      made[id] = small;
      added.push({ id, url: small.toDataURL('image/webp', 0.86) });
    } catch { /* an unreadable file is counted below */ }
  }
  if (!added.length) return say('This browser cannot read that image. Try a JPG or PNG.');
  mine = [...added, ...mine].slice(0, KEEP);
  let kept = storeMine();
  while (!kept && mine.length > added.length) { mine.pop(); kept = storeMine(); }
  renderShelf();
  await choose(added[0].id);
  const skipped = files.length - added.length;
  say(skipped ? `Added ${added.length}. ${skipped} could not be read; try JPG or PNG.`
    : kept ? 'Done. Your photo is saved in the row above.'
    : 'Done. There is no room to save it, so it will be gone after you close this page.');
}
$('file').addEventListener('change', e => { openImages(e.target.files); e.target.value = ''; });
stage.addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('over'); });
stage.addEventListener('dragleave', () => stage.classList.remove('over'));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {              /* a drop anywhere counts, so the browser never leaves the page */
  e.preventDefault(); stage.classList.remove('over');
  if (e.dataTransfer.files.length) openImages(e.dataTransfer.files);
});
addEventListener('paste', e => {
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length) openImages(files);
});

$('bUndo').addEventListener('click', undo);
$('bRedo').addEventListener('click', redo);
$('zIn').addEventListener('click', () => zoomAt(view.clientWidth / 2, view.clientHeight / 2, 1.8));
$('zOut').addEventListener('click', () => zoomAt(view.clientWidth / 2, view.clientHeight / 2, 1 / 1.8));
$('zFit').addEventListener('click', fit);
$('zClose').addEventListener('click', closeUp);

/* ---------- export ---------- */
let downloads;                                /* null when the hosted page cannot save */
if (window.claude?.use) window.claude.use('downloads').then(d => {
  downloads = d;
  if (!d) $('bSave').hidden = $('bWall').hidden = true;
});
async function saveFile(blob, filename) {
  if (window.claude?.use) {
    if (!downloads) throw new Error('saving is not available in this view');
    await downloads.save({ filename, data: blob });
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
}
$('bSave').addEventListener('click', () => {
  const cw = Math.max(8, Math.min(48, Math.floor(Math.sqrt(2 * 40e6 / (cols * rows)) / 2) * 2));
  const out = document.createElement('canvas');
  out.width = cols * cw; out.height = rows * cw * CH;
  const og = out.getContext('2d');
  og.fillStyle = '#0d0f11';
  og.fillRect(0, 0, out.width, out.height);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      drawCell(og, c * cw, r * cw * CH, cw, cw * CH, (r * cols + c) * 4, 0);
  say('Preparing your PNG…');
  out.toBlob(async blob => {
    if (!blob) return say('The picture is too large to save here. Lower the rifles-across setting and try again.');
    const filename = 'ak47-pixel-art.png';
    try {
      await saveFile(blob, filename);
      say(`Saved ${filename}, ${out.width} × ${out.height} pixels.`);
    } catch (err) {
      say(err?.code === 'declined' ? 'Save cancelled.' : 'The PNG could not be saved. Try again in a moment.');
    }
  }, 'image/png');
});

/* ---------- make it my wallpaper ---------- */
/* The picture laid out for a whole screen. Its edges are stretched outwards to fill what it does not cover. */
function wallpaperCanvas(W, H) {
  const pic = el('canvas', { width: cols, height: rows });              /* one dot per rifle */
  pic.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(cells), cols, rows), 0, 0);
  const tw = Math.max(8, 2 * Math.round(W / 284)), th = tw / 2;         /* 18 × 9 on a 2560 screen */
  const across = Math.ceil(W / tw), down = Math.ceil(H / th);

  /* show all of it, unless trimming a sliver lets it fill the screen */
  let pw = H * 2 * cols / rows, ph = H;
  const shape = pw / W;
  const k = shape > 0.87 && shape < 1.15 ? Math.max(W / pw, 1) : Math.min(W / pw, 1);
  pw *= k; ph *= k;
  const w = Math.ceil(pw / tw - 0.01), h = Math.ceil(ph / th - 0.01);
  const x = Math.floor((across - w) / 2), y = Math.floor((down - h) / 2);

  const canvas = (width, height) => {
    const c = el('canvas', { width, height });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    return [c, g];
  };
  const [grid, g] = canvas(across, down);
  const edge = (sx, sy, sw, sh, width, height) => {                     /* an edge averaged into one line */
    const [line, lg] = canvas(width, height);
    lg.drawImage(pic, sx, sy, sw, sh, 0, 0, width, height);
    return line;
  };
  const ex = Math.max(1, Math.round(cols * 0.03)), ey = Math.max(1, Math.round(rows * 0.03));
  const fx = Math.ceil(w * 0.06), fy = Math.ceil(h * 0.06);
  if (x > 0) {
    g.drawImage(edge(0, 0, ex, rows, 1, h), 0, y, x + fx, h);
    g.drawImage(edge(cols - ex, 0, ex, rows, 1, h), x + w - fx, y, across - x - w + fx, h);
  }
  if (y > 0) {
    g.drawImage(edge(0, 0, cols, ey, w, 1), x, 0, w, y + fy);
    g.drawImage(edge(0, rows - ey, cols, ey, w, 1), x, y + h - fy, w, down - y - h + fy);
  }
  const [mid, mg] = canvas(w, h);
  mg.drawImage(pic, 0, 0, w, h);
  if (x > 0 || y > 0) {                                                 /* soften the join */
    const fade = mg.createLinearGradient(0, 0, x > 0 ? w : 0, x > 0 ? 0 : h);
    fade.addColorStop(0, 'transparent'); fade.addColorStop(0.06, '#000');
    fade.addColorStop(0.94, '#000'); fade.addColorStop(1, 'transparent');
    mg.globalCompositeOperation = 'destination-in';
    mg.fillStyle = fade;
    mg.fillRect(0, 0, w, h);
  }
  g.drawImage(mid, x, y);

  const px = g.getImageData(0, 0, across, down).data;
  const [out, og] = canvas(W, H);
  og.fillStyle = '#0d0f11';
  og.fillRect(0, 0, W, H);
  for (let r = 0; r < down; r++)
    for (let c = 0; c < across; c++) {
      const i = (r * across + c) * 4;
      if (px[i + 3] < 128) continue;
      const [fill, kind] = RIFLE.tile(px[i], px[i + 1], px[i + 2], look);
      og.fillStyle = `rgb(${fill})`;
      og.fillRect(c * tw, r * th, tw, th);
      og.drawImage(RIFLE.layer(kind, tw), c * tw, r * th, tw, th);
    }
  return out;
}
$('bWall').addEventListener('click', async () => {
  if (!cols) return;
  $('bWall').disabled = true;
  say('Making your wallpaper…');
  await new Promise(r => setTimeout(r, 50));
  try {
    const wide = screen.width * devicePixelRatio, k = Math.min(1, 3840 / wide);
    const W = Math.round(wide * k), H = Math.round(screen.height * devicePixelRatio * k);
    const blob = await new Promise(r => wallpaperCanvas(W, H).toBlob(r, 'image/png'));
    await saveFile(blob, 'ak47-wallpaper.png');
    say('Saved ak47-wallpaper.png. Right-click it and choose “Set as desktop background”.', 15000);
  } catch (err) {
    say(err?.code === 'declined' ? 'Save cancelled.' : 'The wallpaper picture could not be saved.');
  }
  $('bWall').disabled = false;
});

/* ---------- start ---------- */
new ResizeObserver(() => { if (cols) { clampView(); redraw(); } }).observe(stage);
requestAnimationFrame(() => setTimeout(async () => {
  await RIFLE.load();
  if (load()) rebuildBuffer();
  else fromSource(await picture('cow'), 130);
  for (const b of $('looks').children) b.setAttribute('aria-pressed', b.dataset.look === look);
  renderShelf(); setColor(color); buttons(); fit();
}, 30));
})();
