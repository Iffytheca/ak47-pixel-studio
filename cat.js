/* Paints the built-in tabby portrait, strand by strand, on a canvas.
   Everything is seeded, so the cat looks the same on every visit. */
function paintCat(side = 0, top = 0) {
  const W = 900, H = 1000;
  const cv = document.createElement('canvas');
  const FW = W + side * 2, FH = H + top;
  cv.width = FW; cv.height = FH;
  const g = cv.getContext('2d', { willReadFrequently: true });   /* many tiny strokes: the CPU rasteriser is quicker */

  let seed = 20261227;
  const rnd = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rr = (a, b) => a + (b - a) * rnd();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  /* value noise */
  const N = 64, lattice = Array.from({ length: N * N }, rnd);
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const at = (i, j) => lattice[((j % N + N) % N) * N + ((i % N + N) % N)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) +
           (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy;
  };

  /* soft ellipse: 1 inside, fading to 0 at the rim */
  const blob = (x, y, cx, cy, rx, ry, rot = 0, soft = 0.45) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    const dx = x - cx, dy = y - cy;
    const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
    return 1 - smooth(1 - soft, 1 + soft * 0.4, Math.hypot(u, v));
  };
  /* soft thick curve (quadratic), tapering at both ends */
  const curves = new Map();
  const curve = (x0, y0, cx, cy, x1, y1, w) => {
    const key = x0 * 1e6 + y0 * 1e3 + x1 + cy / 1000;
    let k = curves.get(key);
    if (k) return k;
    k = { p: [], x0: Math.min(x0, cx, x1) - w * 1.4, x1: Math.max(x0, cx, x1) + w * 1.4,
          y0: Math.min(y0, cy, y1) - w * 1.4, y1: Math.max(y0, cy, y1) + w * 1.4 };
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
      const r = w * (0.45 + 0.55 * Math.sin(Math.PI * clamp(t, 0.08, 0.92)));
      k.p.push(a * x0 + b * cx + c * x1, a * y0 + b * cy + c * y1, 1 / (r * r));
    }
    curves.set(key, k);
    return k;
  };
  const stripe = (x, y, x0, y0, cx, cy, x1, y1, w) => {
    const k = curve(x0, y0, cx, cy, x1, y1, w);
    if (x < k.x0 || x > k.x1 || y < k.y0 || y > k.y1) return 0;
    let best = 81;
    for (let i = 0; i < k.p.length; i += 3) {
      const dx = x - k.p[i], dy = y - k.p[i + 1], d = (dx * dx + dy * dy) * k.p[i + 2];
      if (d < best) best = d;
    }
    return 1 - smooth(0.55, 1.35, Math.sqrt(best));
  };

  /* ---------- background: out-of-focus room ---------- */
  const bg = g.createLinearGradient(0, 0, FW, FH);
  bg.addColorStop(0, '#5d7d78');
  bg.addColorStop(0.55, '#38534f');
  bg.addColorStop(1, '#1c2b2b');
  g.fillStyle = bg; g.fillRect(0, 0, FW, FH);
  for (let i = 0; i < Math.round(60 * FW * FH / (W * H)); i++) {
    const x = rr(0, FW), y = rr(0, FH), r = rr(40, 130);
    const tone = rnd() < 0.5 ? [160, 190, 170] : rnd() < 0.5 ? [208, 178, 128] : [20, 38, 40];
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, css(tone, 0.22));
    rg.addColorStop(0.7, css(tone, 0.12));
    rg.addColorStop(1, css(tone, 0));
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  g.translate(side, top);             /* the cat itself is drawn in its own 900 x 1000 frame */

  /* ---------- silhouette ---------- */
  const head = new Path2D();
  head.moveTo(450, 205);
  head.bezierCurveTo(545, 200, 640, 232, 682, 300);
  head.bezierCurveTo(725, 368, 728, 430, 738, 488);
  head.bezierCurveTo(750, 540, 718, 590, 668, 622);
  head.bezierCurveTo(610, 690, 535, 728, 450, 730);
  head.bezierCurveTo(365, 728, 290, 690, 232, 622);
  head.bezierCurveTo(182, 590, 150, 540, 162, 488);
  head.bezierCurveTo(172, 430, 175, 368, 218, 300);
  head.bezierCurveTo(260, 232, 355, 200, 450, 205);
  head.closePath();

  const earPath = (m) => {            /* m = -1 left, 1 right */
    const X = v => 450 + m * v;
    const p = new Path2D();
    p.moveTo(X(95), 245);
    p.bezierCurveTo(X(150), 165, X(225), 78, X(284), 52);
    p.bezierCurveTo(X(305), 45, X(312), 62, X(314), 88);
    p.bezierCurveTo(X(320), 180, X(300), 290, X(268), 385);
    p.closePath();
    return p;
  };
  const chest = new Path2D();
  chest.moveTo(245, 600);
  chest.bezierCurveTo(200, 720, 120, 810, 100, 1010);
  chest.lineTo(800, 1010);
  chest.bezierCurveTo(780, 810, 700, 720, 655, 600);
  chest.closePath();

  const probe = document.createElement('canvas').getContext('2d');
  const inHead = (x, y) => probe.isPointInPath(head, x, y);
  const inChest = (x, y) => probe.isPointInPath(chest, x, y);
  const earL = earPath(-1), earR = earPath(1);
  const inEar = (x, y) => probe.isPointInPath(earL, x, y) || probe.isPointInPath(earR, x, y);

  /* ---------- coat colour at a point ---------- */
  const BASE = [146, 116, 87], WARM = [178, 134, 90], COOL = [118, 105, 92],
        DARK = [42, 30, 22], CREAM = [235, 224, 208], WHITE = [250, 246, 238];

  function coat(x, y) {
    const wob = (noise(x / 17, y / 17) - 0.5) * 17 + (noise(x / 6, y / 6) - 0.5) * 6;
    const X = x + wob, Y = y + wob * 0.6;
    const mx = 450 - Math.abs(X - 450);          /* mirror to the left half */
    let c = mix(COOL, BASE, smooth(0.3, 0.7, noise(x / 90, y / 90)));
    c = mix(c, WARM, blob(x, y, 450, 505, 90, 170, 0, 0.8) * 0.75);
    c = mix(c, WARM, blob(mx, y, 270, 520, 130, 90, 0, 0.8) * 0.45);

    let s = 0;
    /* forehead M */
    s = Math.max(s, stripe(mx, Y, 372, 372, 362, 300, 388, 262, 13));
    s = Math.max(s, stripe(mx, Y, 388, 262, 400, 320, 432, 352, 11));
    s = Math.max(s, stripe(mx, Y, 432, 352, 440, 290, 428, 212, 10));
    s = Math.max(s, stripe(mx, Y, 448, 300, 452, 250, 447, 200, 7));
    s = Math.max(s, stripe(mx, Y, 396, 250, 385, 225, 395, 198, 9) * 0.9);
    s = Math.max(s, stripe(mx, Y, 340, 340, 300, 270, 318, 215, 11));
    /* lines running back from the eyes and across the cheeks */
    s = Math.max(s, stripe(mx, Y, 300, 448, 245, 462, 165, 438, 12));
    s = Math.max(s, stripe(mx, Y, 310, 505, 248, 545, 158, 528, 14));
    s = Math.max(s, stripe(mx, Y, 326, 562, 280, 610, 200, 608, 13));
    s = Math.max(s, stripe(mx, Y, 290, 385, 240, 370, 188, 352, 10) * 0.85);
    s = Math.max(s, stripe(mx, Y, 275, 660, 330, 700, 400, 712, 11) * 0.7);
    c = mix(c, DARK, s * 0.88);

    /* broken ticking everywhere */
    const tick = smooth(0.58, 0.78, noise(X / 11, Y / 24));
    c = mix(c, DARK, tick * 0.3);
    c = mix(c, [205, 178, 142], smooth(0.62, 0.85, noise(X / 9 + 31, Y / 14)) * 0.35);

    /* pale surrounds of the eyes */
    const around = Math.max(blob(mx, y, 357, 386, 74, 30, 0.12, 0.5), blob(mx, y, 362, 492, 76, 30, -0.1, 0.5));
    c = mix(c, CREAM, around * 0.78);
    /* nose bridge */
    c = mix(c, [176, 128, 86], blob(x, y, 450, 505, 36, 100, 0, 0.6) * 0.65);

    /* muzzle, chin */
    const muzzle = Math.max(
      blob(X, Y, 408, 610, 66, 52, -0.15, 0.4),
      blob(X, Y, 492, 610, 66, 52, 0.15, 0.4),
      blob(X, Y, 450, 680, 82, 52, 0, 0.45),
      blob(X, Y, 450, 558, 26, 34, 0, 0.6) * 0.85);
    c = mix(c, CREAM, muzzle);
    c = mix(c, WHITE, muzzle * smooth(590, 650, y) * 0.8);

    /* dark tear lines beside the nose */
    c = mix(c, DARK, stripe(mx, y, 392, 468, 420, 490, 418, 548, 9) * 0.7);

    /* roundness */
    const edge = Math.hypot((x - 450) / 300, (y - 470) / 280);
    c = mix(c, [26, 19, 15], smooth(0.62, 1.12, edge) * 0.42);
    c = mix(c, [255, 238, 205], blob(x, y, 345, 300, 190, 170, -0.3, 1) * 0.16);
    return c;
  }

  function chestCoat(x, y) {
    const wob = (noise(x / 25, y / 25) - 0.5) * 30;
    let c = mix(COOL, BASE, noise(x / 70, y / 70));
    const band = Math.sin((y + wob * 2.4 - Math.abs(x - 450) * 0.45) / 27);
    c = mix(c, DARK, smooth(0.25, 0.85, band) * 0.78);
    const bib = blob(x + wob, y + wob, 450, 850, 140, 240, 0, 0.55);
    c = mix(c, WHITE, bib);
    /* shadow under the chin */
    c = mix(c, [30, 22, 18], blob(x, y, 450, 728, 240, 70, 0, 0.9) * 0.62);
    c = mix(c, [18, 14, 12], smooth(140, 330, Math.abs(x - 450)) * 0.45);
    return c;
  }

  /* ---------- strands ---------- */
  function strand(x, y, ang, len, width, col, alpha, curl) {
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    const qx = x + Math.cos(ang + curl) * len * 0.55, qy = y + Math.sin(ang + curl) * len * 0.55;
    const nx = -Math.sin(ang) * width, ny = Math.cos(ang) * width;
    g.fillStyle = css(col, alpha);
    g.beginPath();
    g.moveTo(x + nx, y + ny);
    g.quadraticCurveTo(qx + nx * 0.5, qy + ny * 0.5, ex, ey);
    g.quadraticCurveTo(qx - nx * 0.5, qy - ny * 0.5, x - nx, y - ny);
    g.fill();
  }

  function underpaint(path, fn, x0, y0, x1, y1) {
    g.save(); g.clip(path);
    for (let y = y0; y < y1; y += 5)
      for (let x = x0; x < x1; x += 5) {
        g.fillStyle = css(fn(x + 2.5, y + 2.5));
        g.fillRect(x, y, 5.6, 5.6);
      }
    g.restore();
  }

  function furField(test, fn, flow, lenAt, count, box, width) {
    let made = 0, tries = 0;
    while (made < count && tries < count * 4) {
      tries++;
      const x = rr(box[0], box[2]), y = rr(box[1], box[3]);
      if (!test(x, y)) continue;
      made++;
      const c = fn(x, y);
      const shade = rr(-24, 26);
      const col = [clamp(c[0] + shade, 0, 255), clamp(c[1] + shade, 0, 255), clamp(c[2] + shade * 0.95, 0, 255)];
      const ang = flow(x, y) + rr(-0.22, 0.22);
      strand(x, y, ang, lenAt(x, y) * rr(0.65, 1.35), width * rr(0.7, 1.3), col, rr(0.55, 0.95), rr(-0.25, 0.25));
    }
  }

  /* ----- body ----- */
  const chestFlow = (x, y) => Math.PI / 2 + (x - 450) / 520;
  underpaint(chest, chestCoat, 100, 600, 805, 1000);
  furField(inChest, chestCoat, chestFlow, () => 34, 9000, [90, 600, 810, 1000], 1.7);

  /* loose fur along the shoulders */
  for (let i = 0; i < 1500; i++) {
    const m = rnd() < 0.5 ? -1 : 1, y = rr(640, 1000);
    let lo = 0, hi = 420;
    for (let k = 0; k < 11; k++) {
      const mid = (lo + hi) / 2;
      inChest(450 + m * mid, y) ? lo = mid : hi = mid;
    }
    const x = 450 + m * (lo - rr(0, 20));
    const c = chestCoat(x, y), sh = rr(0, 50);
    strand(x, y, chestFlow(x, y) - m * rr(0.15, 0.6), rr(26, 52), rr(0.7, 1.5),
      [c[0] + sh, c[1] + sh, c[2] + sh], rr(0.35, 0.75), rr(-0.3, 0.3));
  }

  /* ----- ears ----- */
  for (const m of [-1, 1]) {
    const X = v => 450 + m * v;
    const p = m < 0 ? earL : earR;
    const backCoat = (x, y) => {
      let c = mix([108, 84, 62], [46, 32, 24], smooth(190, 60, y));
      return mix(c, [160, 128, 96], noise(x / 14, y / 14) * 0.45);
    };
    underpaint(p, backCoat, m < 0 ? 130 : 540, 40, m < 0 ? 360 : 770, 390);
    /* inner ear */
    const inner = new Path2D();
    inner.moveTo(X(130), 262);
    inner.bezierCurveTo(X(185), 180, X(235), 118, X(285), 84);
    inner.bezierCurveTo(X(298), 165, X(282), 260, X(245), 338);
    inner.closePath();
    const ig = g.createRadialGradient(X(215), 262, 8, X(228), 205, 135);
    ig.addColorStop(0, '#3f2420');
    ig.addColorStop(0.45, '#a86a62');
    ig.addColorStop(0.85, '#d69a8c');
    ig.addColorStop(1, '#6e4a3c');
    g.save(); g.filter = 'blur(3px)'; g.fillStyle = ig; g.fill(inner); g.restore();
    /* rim strands */
    furField((x, y) => probe.isPointInPath(p, x, y) && !probe.isPointInPath(inner, x, y),
      backCoat,
      (x, y) => Math.atan2(y - 320, x - X(150)),
      () => 17, 1500, [130, 40, 770, 390], 1.2);
    /* pale tufts growing from the inner edge */
    for (let i = 0; i < 150; i++) {
      const t = rnd();
      const bx = X(128 + 90 * t + rr(-8, 30)), by = 270 - 115 * t + rr(-5, 60);
      const ang = Math.atan2(rr(-95, -25), m * rr(25, 80));
      strand(bx, by, ang, rr(30, 82), rr(0.5, 1.1), [240, 228, 210], rr(0.3, 0.75), m * rr(-0.45, 0.1));
    }
    /* tip tuft */
    for (let i = 0; i < 14; i++)
      strand(X(rr(278, 300)), rr(58, 80), Math.atan2(-1, m * rr(0.15, 0.6)), rr(14, 32), 0.9, [70, 52, 38], 0.85, rr(-0.2, 0.2));
  }

  /* ----- head ----- */
  const flow = (x, y) => {
    const dx = x - 450, dy = y - 545;
    let a = Math.atan2(dy, dx);
    const k = blob(x, y, 450, 420, 75, 210, 0, 0.8);      /* brow fur runs upward */
    if (k > 0) {
      const up = -Math.PI / 2 + (x - 450) / 170;
      let d = up - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      a += d * k;
    }
    return a;
  };
  const lenAt = (x, y) => {
    const d = Math.hypot(x - 450, y - 545);
    let l = 7 + smooth(30, 290, d) * 27;
    if (Math.hypot((Math.abs(x - 450) - 93) / 1.4, y - 440) < 72) l *= 0.6;
    return l;
  };
  g.save(); g.filter = 'blur(10px)'; g.fillStyle = 'rgba(70,52,40,.9)'; g.fill(head); g.restore();
  underpaint(head, coat, 150, 195, 752, 736);
  furField(inHead, coat, flow, lenAt, 26000, [150, 195, 752, 736], 1.25);

  /* cheek ruff and soft outline */
  for (let i = 0; i < 2600; i++) {
    const a = rr(0, Math.PI * 2);
    let lo = 0, hi = 420;
    for (let k = 0; k < 11; k++) {
      const mid = (lo + hi) / 2;
      inHead(450 + Math.cos(a) * mid, 480 + Math.sin(a) * mid) ? lo = mid : hi = mid;
    }
    const d = lo - rr(2, 24);
    const x = 450 + Math.cos(a) * d, y = 480 + Math.sin(a) * d;
    if (inEar(x, y) && y < 300) continue;
    const side = Math.abs(Math.cos(a));
    const c = coat(x, y), sh = rr(-10, 45);
    strand(x, y, flow(x, y) + rr(-0.2, 0.35) * Math.sign(Math.cos(a)),
      rr(14, 30) + side * side * 24, rr(0.5, 1.2),
      [clamp(c[0] + sh, 0, 255), clamp(c[1] + sh, 0, 255), clamp(c[2] + sh, 0, 255)], rr(0.35, 0.75), rr(-0.3, 0.3));
  }

  /* ---------- eyes ---------- */
  for (const m of [-1, 1]) {
    const cx = 450 + m * 98, cy = 438;
    g.save();
    g.translate(cx, cy);
    g.scale(m, 1);                    /* +x points to the outer corner */
    g.rotate(-0.13);
    const eye = new Path2D();
    eye.moveTo(-58, 12);
    eye.bezierCurveTo(-40, -30, 8, -46, 36, -32);
    eye.bezierCurveTo(52, -24, 60, -12, 62, -6);
    eye.bezierCurveTo(46, 26, 16, 40, -12, 36);
    eye.bezierCurveTo(-34, 33, -48, 22, -58, 12);
    eye.closePath();

    g.save(); g.filter = 'blur(2px)'; g.strokeStyle = '#1c120c'; g.lineWidth = 13; g.lineJoin = 'round'; g.stroke(eye); g.restore();

    g.save();
    g.clip(eye);
    const iris = g.createRadialGradient(2, 4, 4, 2, 0, 58);
    iris.addColorStop(0, '#f4d152');
    iris.addColorStop(0.34, '#dcc23c');
    iris.addColorStop(0.62, '#94ad3e');
    iris.addColorStop(0.86, '#5d7a2e');
    iris.addColorStop(1, '#2b3314');
    g.fillStyle = iris; g.fillRect(-70, -55, 140, 110);
    for (let i = 0; i < 240; i++) {
      const a = rr(0, Math.PI * 2), r0 = rr(8, 26), r1 = r0 + rr(8, 26);
      g.strokeStyle = rnd() < 0.5 ? 'rgba(255,230,120,.34)' : 'rgba(52,70,14,.34)';
      g.lineWidth = rr(0.6, 1.8);
      g.beginPath();
      g.moveTo(2 + Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(2 + Math.cos(a) * r1, Math.sin(a) * r1);
      g.stroke();
    }
    g.rotate(0.13);
    g.fillStyle = '#060503';
    g.beginPath(); g.ellipse(2, 0, 13, 35, 0, 0, Math.PI * 2); g.fill();
    g.rotate(-0.13);
    const lid = g.createLinearGradient(0, -44, 0, 4);
    lid.addColorStop(0, 'rgba(10,6,2,.85)');
    lid.addColorStop(1, 'rgba(10,6,2,0)');
    g.fillStyle = lid; g.fillRect(-70, -55, 140, 70);
    g.restore();

    g.strokeStyle = '#140c07'; g.lineWidth = 4.5; g.stroke(eye);
    /* upper lid line and inner corner */
    g.lineCap = 'round';
    g.lineWidth = 8;
    g.beginPath(); g.moveTo(-56, 10); g.bezierCurveTo(-40, -32, 10, -49, 40, -31); g.stroke();
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(-55, 11); g.quadraticCurveTo(-66, 24, -68, 36); g.stroke();
    g.strokeStyle = 'rgba(240,226,205,.75)'; g.lineWidth = 4.5;
    g.beginPath(); g.moveTo(-42, 31); g.quadraticCurveTo(0, 54, 46, 24); g.stroke();
    g.restore();

    /* catchlights sit on the same side in both eyes */
    g.fillStyle = 'rgba(255,255,255,.96)';
    g.beginPath(); g.ellipse(cx - 17, cy - 15, 10, 8.5, -0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.beginPath(); g.arc(cx + 19, cy + 13, 4.5, 0, Math.PI * 2); g.fill();
  }

  /* ---------- nose and mouth ---------- */
  const nose = new Path2D();
  nose.moveTo(414, 562);
  nose.bezierCurveTo(430, 551, 470, 551, 486, 562);
  nose.bezierCurveTo(489, 576, 470, 594, 455, 603);
  nose.quadraticCurveTo(450, 606, 445, 603);
  nose.bezierCurveTo(430, 594, 411, 576, 414, 562);
  nose.closePath();
  const ng = g.createLinearGradient(0, 552, 0, 604);
  ng.addColorStop(0, '#e59a93');
  ng.addColorStop(0.55, '#c9716c');
  ng.addColorStop(1, '#8c4643');
  g.save(); g.filter = 'blur(1px)'; g.fillStyle = ng; g.fill(nose); g.restore();
  g.strokeStyle = '#5b2a28'; g.lineWidth = 3; g.stroke(nose);
  g.fillStyle = '#3a1716';
  for (const m of [-1, 1]) {
    g.beginPath(); g.ellipse(450 + m * 23, 572, 9, 5, m * 0.7, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = 'rgba(255,225,220,.6)';
  g.beginPath(); g.ellipse(441, 560, 14, 4, -0.1, 0, Math.PI * 2); g.fill();

  g.strokeStyle = '#54332b'; g.lineCap = 'round'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(450, 603); g.lineTo(450, 632); g.stroke();
  g.lineWidth = 4.5;
  for (const m of [-1, 1]) {
    g.beginPath(); g.moveTo(450, 632);
    g.bezierCurveTo(450 + m * 8, 650, 450 + m * 30, 660, 450 + m * 52, 655);
    g.stroke();
  }
  g.save(); g.filter = 'blur(4px)'; g.fillStyle = 'rgba(120,70,62,.45)';
  g.beginPath(); g.ellipse(450, 660, 26, 9, 0, 0, Math.PI * 2); g.fill(); g.restore();

  /* ---------- whisker roots and whiskers ---------- */
  for (const m of [-1, 1]) {
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 5; k++) {
        g.fillStyle = 'rgba(78,52,40,.75)';
        g.beginPath();
        g.arc(450 + m * (38 + k * 15 + row * 2), 598 + row * 13 + k * k * 0.9 - k * 3, 2.3, 0, Math.PI * 2);
        g.fill();
      }
    for (let i = 0; i < 13; i++) {
      const sx = 450 + m * rr(45, 100), sy = rr(598, 640);
      const ex = 450 + m * rr(270, 420), ey = sy + rr(-75, 115);
      strandLine(sx, sy, 450 + m * rr(190, 260), sy + rr(-58, 4), ex, ey, rr(2.6, 4.4), rr(0.75, 1));
    }
    /* brow whiskers */
    for (let i = 0; i < 7; i++) {
      const sx = 450 + m * rr(62, 118), sy = rr(368, 392);
      strandLine(sx, sy, sx + m * rr(20, 70), sy - rr(60, 100), sx + m * rr(80, 170), sy - rr(75, 140), rr(1.6, 2.6), rr(0.6, 0.85));
    }
  }
  function strandLine(x0, y0, cx, cy, x1, y1, w, a) {
    const n = 18;
    let px = x0, py = y0;
    g.lineCap = 'round';
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1;
      const y = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1;
      g.strokeStyle = `rgba(255,251,243,${a * (1 - t * 0.45)})`;
      g.lineWidth = w * (1 - t * 0.8);
      g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke();
      px = x; py = y;
    }
  }

  return cv;
}
