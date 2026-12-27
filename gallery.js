/* Eight painted pictures for the gallery. Each one is seeded, so it looks the same every visit. */
const PAINTINGS = (() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rgb = (c, a = 1) => `rgba(${clamp(c[0], 0, 255) | 0},${clamp(c[1], 0, 255) | 0},${clamp(c[2], 0, 255) | 0},${a})`;

  function kit(seed, W, H) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const probe = document.createElement('canvas').getContext('2d');
    const rnd = () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const rr = (a, b) => a + (b - a) * rnd();
    const N = 64, lattice = Array.from({ length: N * N }, rnd);
    const at = (i, j) => lattice[(j & 63) * N + (i & 63)];
    const noise = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) +
             (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy;
    };
    const blob = (x, y, cx, cy, rx, ry, rot = 0, soft = 0.45) => {
      const c = Math.cos(rot), s = Math.sin(rot), dx = x - cx, dy = y - cy;
      return 1 - smooth(1 - soft, 1 + soft * 0.4, Math.hypot((dx * c + dy * s) / rx, (-dx * s + dy * c) / ry));
    };
    const linear = (x0, y0, x1, y1, stops) => {
      const l = g.createLinearGradient(x0, y0, x1, y1);
      stops.forEach(([o, c]) => l.addColorStop(o, c));
      return l;
    };
    const radial = (cx, cy, r0, r1, stops) => {
      const l = g.createRadialGradient(cx, cy, r0, cx, cy, r1);
      stops.forEach(([o, c]) => l.addColorStop(o, c));
      return l;
    };
    const ellipse = (cx, cy, rx, ry, rot = 0) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, rot, 0, TAU); return p; };
    const shape = d => new Path2D(d);
    const fill = (p, style, blur = 0) => {
      g.save(); if (blur) g.filter = `blur(${blur}px)`; g.fillStyle = style; g.fill(p); g.restore();
    };
    const stroke = (p, style, width, blur = 0) => {
      g.save(); if (blur) g.filter = `blur(${blur}px)`; g.strokeStyle = style; g.lineWidth = width;
      g.lineCap = g.lineJoin = 'round'; g.stroke(p); g.restore();
    };
    const inside = (p, x, y) => probe.isPointInPath(p, x, y);
    function background(stops, spots, count = 60) {
      g.fillStyle = linear(0, 0, W * 0.4, H, stops); g.fillRect(0, 0, W, H);
      for (let i = 0; i < count; i++) {
        const x = rr(0, W), y = rr(0, H), r = rr(30, 120), tone = spots[(rnd() * spots.length) | 0];
        g.fillStyle = radial(x, y, 0, r, [[0, rgb(tone, 0.3)], [0.7, rgb(tone, 0.16)], [1, rgb(tone, 0)]]);
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    function strand(x, y, ang, len, width, col, alpha, curl = 0) {
      const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
      const qx = x + Math.cos(ang + curl) * len * 0.55, qy = y + Math.sin(ang + curl) * len * 0.55;
      const nx = -Math.sin(ang) * width, ny = Math.cos(ang) * width;
      g.fillStyle = rgb(col, alpha);
      g.beginPath();
      g.moveTo(x + nx, y + ny);
      g.quadraticCurveTo(qx + nx * 0.5, qy + ny * 0.5, ex, ey);
      g.quadraticCurveTo(qx - nx * 0.5, qy - ny * 0.5, x - nx, y - ny);
      g.fill();
    }
    /* a coat: colour field first, then thousands of strands following the flow */
    function fur(path, box, colour, flow, { count = 6000, len = 18, width = 1.3, jitter = 24, base = true } = {}) {
      const [x0, y0, x1, y1] = box;
      if (base) {
        g.save(); g.clip(path);
        for (let y = y0; y < y1; y += 6)
          for (let x = x0; x < x1; x += 6) { g.fillStyle = rgb(colour(x + 3, y + 3)); g.fillRect(x, y, 6.6, 6.6); }
        g.restore();
      }
      for (let made = 0, tries = 0; made < count && tries < count * 5; tries++) {
        const x = rr(x0, x1), y = rr(y0, y1);
        if (!inside(path, x, y)) continue;
        made++;
        const c = colour(x, y), s = rr(-jitter, jitter);
        const l = typeof len === 'function' ? len(x, y) : len;
        strand(x, y, flow(x, y) + rr(-0.2, 0.2), l * rr(0.65, 1.35), width * rr(0.7, 1.3), [c[0] + s, c[1] + s, c[2] + s], rr(0.55, 0.95), rr(-0.25, 0.25));
      }
    }
    function glint(x, y, r) {
      fill(ellipse(x - r * 0.32, y - r * 0.34, r * 0.22, r * 0.19), 'rgba(255,255,255,.96)');
      fill(ellipse(x + r * 0.34, y + r * 0.3, r * 0.1, r * 0.1), 'rgba(255,255,255,.55)');
    }
    function whiskers(cx, cy, count, reach, colour = '255,250,240') {
      for (const m of [-1, 1])
        for (let i = 0; i < count; i++) {
          const x = cx + m * rr(30, 70), y = cy + rr(-20, 26);
          const p = new Path2D();
          p.moveTo(x, y);
          p.quadraticCurveTo(x + m * reach * 0.55, y + rr(-55, 5), x + m * rr(reach * 0.8, reach * 1.15), y + rr(-60, 90));
          stroke(p, `rgba(${colour},${rr(0.7, 0.95)})`, rr(2.4, 3.8));
        }
    }
    return { cv, g, rnd, rr, noise, blob, linear, radial, ellipse, shape, fill, stroke, inside, background, strand, fur, glint, whiskers };
  }

  /* ---------- panda ---------- */
  function panda() {
    const k = kit(11, 900, 1000), { g, blob, noise, rr } = k;
    k.background([[0, '#a9c77f'], [0.6, '#5f8a4c'], [1, '#2c4a2b']], [[214, 232, 160], [70, 112, 50], [236, 240, 196]]);
    for (const [x, w] of [[70, 46], [170, 26], [760, 34], [850, 52]]) {
      g.save(); g.filter = 'blur(7px)';
      g.fillStyle = k.linear(x, 0, x + w, 0, [[0, '#46692c'], [0.45, '#a9c862'], [1, '#3d5c28']]);
      g.fillRect(x, -20, w, 1040);
      g.fillStyle = 'rgba(40,60,20,.8)';
      for (let y = rr(40, 160); y < 1000; y += rr(170, 260)) g.fillRect(x - 3, y, w + 6, 9);
      g.restore();
    }
    const black = (x, y) => { const v = noise(x / 14, y / 14) * 26; return [22 + v, 21 + v, 23 + v]; };
    const white = (x, y) => {
      const edge = Math.hypot((x - 450) / 290, (y - 470) / 270);
      let c = mix([250, 247, 238], [228, 222, 208], noise(x / 40, y / 40));
      c = mix(c, [168, 166, 164], smooth(0.62, 1.12, edge) * 0.75);
      return c;
    };
    const out = (cx, cy) => (x, y) => Math.atan2(y - cy, x - cx);
    const body = k.shape('M180 1010 C190 800 290 690 450 690 C610 690 710 800 720 1010 Z');
    k.fur(body, [180, 690, 720, 1000], (x, y) => y < 800 + Math.abs(x - 450) * -0.1 || Math.abs(x - 450) > 150 ? black(x, y) : white(x, y),
      (x, y) => Math.PI / 2 + (x - 450) / 320, { count: 5000, len: 34, width: 1.8 });
    for (const x of [225, 675]) {
      const ear = k.ellipse(x, 235, 108, 105);
      k.fill(ear, '#161517', 5);
      k.fur(ear, [x - 108, 130, x + 108, 340], black, out(x, 250), { count: 1900, len: 22, jitter: 14 });
    }
    const head = k.shape('M450 210 C640 210 750 340 748 490 C760 620 640 735 450 735 C260 735 140 620 152 490 C150 340 260 210 450 210 Z');
    k.fill(head, 'rgba(235,230,218,.9)', 9);
    k.fur(head, [150, 210, 750, 735], white, out(450, 540), { count: 17000, len: (x, y) => 7 + smooth(40, 300, Math.hypot(x - 450, y - 540)) * 22, jitter: 13 });
    for (const m of [-1, 1]) {
      const cx = 450 + m * 128, patch = k.ellipse(cx, 462, 74, 104, m * 0.62);
      k.fill(patch, '#1b1a1c', 4);
      k.fur(patch, [cx - 105, 350, cx + 105, 575], black, out(450 + m * 100, 450), { count: 1500, len: 13, jitter: 12, base: false });
      const ex = 450 + m * 104, ey = 438;
      k.fill(k.ellipse(ex, ey, 34, 34), k.radial(ex, ey, 2, 34, [[0, '#7a4a24'], [0.7, '#452612'], [1, '#160b05']]));
      k.stroke(k.ellipse(ex, ey, 35, 35), 'rgba(190,180,170,.55)', 3);
      k.fill(k.ellipse(ex, ey, 17, 17), '#050303');
      k.glint(ex, ey, 34);
    }
    const nose = k.shape('M398 550 C420 530 480 530 502 550 C505 578 478 602 450 608 C422 602 395 578 398 550 Z');
    k.fill(nose, k.linear(0, 535, 0, 610, [[0, '#4a474c'], [0.5, '#17161a'], [1, '#08080a']]));
    k.fill(k.ellipse(436, 548, 24, 7, -0.1), 'rgba(255,255,255,.35)', 2);
    k.stroke(k.shape('M450 606 L450 645 M450 645 C438 668 405 672 385 650 M450 645 C462 668 495 672 515 650'), '#2a2224', 6);
    return k.cv;
  }

  /* ---------- red fox ---------- */
  function fox() {
    const k = kit(23, 900, 1000), { blob, noise } = k;
    k.background([[0, '#9fb8cc'], [0.55, '#5b7690'], [1, '#24364a']], [[222, 234, 244], [170, 190, 206], [60, 82, 104]]);
    const ORANGE = [214, 108, 34], DEEP = [142, 62, 22], WHITE = [250, 244, 232], DARK = [38, 24, 20];
    const chest = k.shape('M250 1010 C240 830 300 700 450 640 C600 700 660 830 650 1010 Z');
    k.fur(chest, [240, 640, 660, 1000], (x, y) => mix(mix(ORANGE, DEEP, noise(x / 50, y / 50)), WHITE, blob(x, y, 450, 850, 120, 240, 0, 0.6)),
      (x) => Math.PI / 2 + (x - 450) / 300, { count: 6000, len: 38, width: 1.8 });
    for (const m of [-1, 1]) {
      const X = v => 450 + m * v;
      const ear = k.shape(`M${X(90)} 330 C${X(140)} 220 ${X(220)} 100 ${X(285)} 52 C${X(325)} 150 ${X(330)} 300 ${X(280)} 440 Z`);
      k.fur(ear, [120, 50, 780, 445], (x, y) => mix(ORANGE, DARK, smooth(230, 90, y)), (x, y) => Math.atan2(y - 420, x - X(150)), { count: 1800, len: 20 });
      const inner = k.shape(`M${X(150)} 320 C${X(190)} 230 ${X(230)} 170 ${X(272)} 120 C${X(298)} 200 ${X(292)} 290 ${X(250)} 385 Z`);
      k.fill(inner, k.linear(0, 120, 0, 385, [[0, '#2a1512'], [0.5, '#5a2e26'], [1, '#c98c74']]), 4);
      for (let i = 0; i < 90; i++) {
        const bx = X(k.rr(150, 255)), by = k.rr(270, 370);
        k.strand(bx, by, Math.atan2(k.rr(-90, -30), m * k.rr(5, 60)), k.rr(30, 75), 0.9, WHITE, k.rr(0.4, 0.85), k.rr(-0.3, 0.3));
      }
    }
    const head = k.shape('M450 260 C560 258 660 310 690 410 C710 470 750 520 800 560 C720 580 700 615 640 640 C570 690 520 770 450 776 C380 770 330 690 260 640 C200 615 180 580 100 560 C150 520 190 470 210 410 C240 310 340 258 450 260 Z');
    const coat = (x, y) => {
      const mx = 450 - Math.abs(x - 450), w = (noise(x / 18, y / 18) - 0.5) * 26;
      let c = mix(ORANGE, DEEP, noise(x / 55, y / 55) * 0.8);
      c = mix(c, [236, 160, 70], blob(x, y, 450, 420, 70, 150, 0, 0.8) * 0.6);
      /* white cheeks and muzzle sweep up from the chin */
      const line = 520 + smooth(0, 190, Math.abs(x - 450)) * 40 - smooth(190, 330, Math.abs(x - 450)) * 20;
      c = mix(c, WHITE, smooth(line - 22, line + 22, y + w));
      c = mix(c, [222, 122, 42], blob(x, y, 450, 520, 52, 150, 0, 0.35));
      c = mix(c, DARK, blob(mx, y, 398, 540, 20, 75, 0.55, 0.7) * 0.85);
      return c;
    };
    k.fur(head, [100, 260, 800, 776], coat, (x, y) => Math.atan2(y - 610, x - 450),
      { count: 22000, len: (x, y) => 8 + smooth(40, 330, Math.hypot(x - 450, y - 610)) * 30, jitter: 20 });
    for (const m of [-1, 1]) {
      k.g.save(); k.g.translate(450 + m * 104, 462); k.g.scale(m, 1); k.g.rotate(-0.28);
      const eye = k.shape('M-46 8 C-24 -30 26 -34 52 -8 C30 24 -16 30 -46 8 Z');
      k.stroke(eye, '#1b0d08', 13, 2);
      k.g.save(); k.g.clip(eye);
      k.fill(k.ellipse(0, -2, 60, 50), k.radial(0, -2, 3, 48, [[0, '#ffd45a'], [0.5, '#e79a1e'], [1, '#6e3206']]));
      k.g.rotate(0.28); k.fill(k.ellipse(0, 0, 8, 28), '#070302');
      k.g.restore();
      k.stroke(eye, '#140906', 4);
      k.stroke(k.shape('M-46 8 C-52 20 -54 32 -52 44'), '#2a140c', 7);
      k.g.restore();
      k.glint(450 + m * 104, 458, 30);
    }
    const nose = k.shape('M408 690 C425 672 475 672 492 690 C490 718 470 738 450 742 C430 738 410 718 408 690 Z');
    k.fill(nose, k.linear(0, 675, 0, 742, [[0, '#4b3a38'], [0.5, '#1a1112'], [1, '#060405']]));
    k.fill(k.ellipse(438, 688, 18, 5), 'rgba(255,255,255,.4)', 1);
    k.stroke(k.shape('M450 742 L450 756 C432 770 412 766 398 754 M450 756 C468 770 488 766 502 754'), '#43261c', 4);
    k.whiskers(450, 705, 9, 250);
    return k.cv;
  }

  /* ---------- great horned owl ---------- */
  function owl() {
    const k = kit(37, 900, 1000), { blob, noise, rr } = k;
    k.background([[0, '#25365c'], [0.6, '#162340'], [1, '#090f1f']], [[84, 112, 170], [40, 60, 100], [190, 200, 230]], 40);
    k.fill(k.ellipse(735, 150, 86, 86), 'rgba(248,240,210,.95)', 3);
    const flowDown = x => Math.PI / 2 + (x - 450) / 500;
    const bark = k.shape('M-20 880 C200 850 650 905 920 860 L920 975 C650 1010 200 960 -20 990 Z');
    k.fur(bark, [0, 850, 900, 1000], (x, y) => mix([96, 68, 46], [40, 27, 18], noise(x / 60, y / 8)), () => 0.02, { count: 1800, len: 44, width: 2 });
    const body = k.shape('M450 130 C640 130 735 300 725 480 C780 620 720 850 450 930 C180 850 120 620 175 480 C165 300 260 130 450 130 Z');
    const coat = (x, y) => {
      const bar = Math.sin(y / 13 + noise(x / 30, y / 30) * 7);
      let c = mix([150, 112, 74], [92, 66, 46], noise(x / 45, y / 45));
      c = mix(c, [226, 206, 170], blob(x, y, 450, 740, 165, 210, 0, 0.6));
      c = mix(c, [46, 30, 20], smooth(0.35, 0.95, bar) * 0.7 * smooth(560, 640, y));
      c = mix(c, [44, 28, 18], smooth(0.62, 0.8, noise(x / 11, y / 26)) * 0.75);
      c = mix(c, [32, 22, 16], smooth(170, 290, Math.abs(x - 450)) * 0.55);
      return c;
    };
    for (const m of [-1, 1]) {
      const X = v => 450 + m * v;
      const tuft = k.shape(`M${X(80)} 190 C${X(150)} 130 ${X(215)} 60 ${X(262)} 22 C${X(262)} 100 ${X(252)} 190 ${X(230)} 260 Z`);
      k.fur(tuft, [180, 20, 720, 262], (x, y) => mix([120, 84, 54], [30, 20, 14], noise(x / 9, y / 20)), () => Math.atan2(-1, m * 0.75), { count: 900, len: 36, width: 1.6 });
    }
    k.fur(body, [120, 130, 780, 930], coat, flowDown, { count: 17000, len: 26, width: 2 });
    for (const m of [-1, 1]) {
      const cx = 450 + m * 113, cy = 370;
      const disc = k.ellipse(cx, cy + 6, 128, 138, m * 0.18);
      k.fur(disc, [cx - 145, 220, cx + 145, 525], (x, y) => {
        const d = Math.hypot(x - cx, y - cy);
        const c = mix([238, 214, 172], [188, 112, 56], smooth(45, 112, d));
        return mix(c, [34, 22, 14], smooth(108, 136, d));
      }, (x, y) => Math.atan2(y - cy, x - cx), { count: 3800, len: 22, jitter: 18 });
      k.fill(k.ellipse(cx, cy, 73, 73), '#1d1009');
      k.fill(k.ellipse(cx, cy, 63, 63), k.radial(cx, cy, 8, 63, [[0, '#ffe34a'], [0.55, '#ffb314'], [1, '#b44d04']]));
      k.fill(k.ellipse(cx, cy, 32, 32), '#060302');
      k.glint(cx, cy, 63);
      k.stroke(k.shape(`M${450 + m * 26} 300 Q${450 + m * 116} 262 ${450 + m * 214} 290`), '#2b1b10', 19, 3);
    }
    for (let i = 0; i < 160; i++) {
      const m = i % 2 ? 1 : -1;
      k.strand(450 + m * rr(2, 30), rr(300, 420), Math.atan2(-rr(0.4, 1), m * rr(0.3, 1)), rr(25, 70), 1.2, [240, 232, 214], rr(0.5, 0.9), m * 0.2);
    }
    const beak = k.shape('M420 414 C430 396 470 396 480 414 C482 458 466 500 450 522 C434 500 418 458 420 414 Z');
    k.fill(beak, k.linear(420, 0, 480, 0, [[0, '#2a2622'], [0.45, '#8d857a'], [1, '#141210']]));
    for (let i = 0; i < 130; i++)
      k.strand(450 + rr(-95, 95), rr(525, 575), Math.PI / 2 + rr(-0.5, 0.5), rr(16, 40), 1.4, [246, 238, 220], rr(0.6, 0.95), rr(-0.3, 0.3));
    for (const x of [360, 540]) {
      for (const dx of [-38, 0, 38]) {
        k.stroke(k.shape(`M${x} 862 Q${x + dx} 870 ${x + dx} 912`), '#d9b56a', 24);
        k.stroke(k.shape(`M${x + dx} 910 Q${x + dx} 935 ${x + dx - 6} 944`), '#171210', 9);
      }
    }
    return k.cv;
  }

  /* ---------- scarlet macaw ---------- */
  function macaw() {
    const k = kit(41, 900, 1000), { blob, noise, rr } = k;
    k.background([[0, '#8fbf6a'], [0.55, '#2f6b3f'], [1, '#10301f']], [[196, 230, 120], [40, 110, 60], [240, 240, 170], [12, 40, 28]], 90);
    const body = k.shape('M300 330 C300 160 470 90 590 150 C680 200 690 300 670 380 C720 520 780 700 830 1010 L230 1010 C230 760 240 600 320 470 C305 430 300 380 300 330 Z');
    const coat = (x, y) => {
      let c = mix([222, 26, 34], [160, 10, 28], noise(x / 60, y / 60));
      const wing = y - (740 - (x - 300) * 0.42) + (noise(x / 25, y / 25) - 0.5) * 40;
      c = mix(c, [255, 204, 20], smooth(-10, 25, wing) * (x < 760 ? 1 : 0));
      c = mix(c, [20, 130, 70], smooth(95, 140, wing));
      c = mix(c, [20, 84, 200], smooth(150, 200, wing));
      return mix(c, [60, 0, 12], smooth(560, 830, x) * 0.45);
    };
    k.fur(body, [230, 100, 850, 1000], coat, (x, y) => y < 420 ? Math.atan2(y - 300, x - 330) : Math.PI / 2 - 0.25,
      { count: 9000, len: (x, y) => y < 420 ? 20 : 46, width: 3.2, jitter: 22 });
    for (let row = 0; row < 7; row++)
      for (let i = 0; i < 14; i++) {
        const x = 400 + i * 34 + (row % 2) * 17, y = 560 + row * 62 - i * 9;
        if (!k.inside(body, x, y)) continue;
        k.stroke(k.shape(`M${x - 17} ${y} Q${x} ${y + 34} ${x + 17} ${y}`), 'rgba(40,6,8,.35)', 4, 1);
      }
    const face = k.shape('M305 270 C340 215 440 205 500 250 C530 310 490 390 420 420 C360 430 320 400 305 350 Z');
    k.fur(face, [300, 205, 535, 430], (x, y) => mix([250, 243, 232], [232, 206, 196], noise(x / 30, y / 30)), (x, y) => Math.atan2(y - 270, x - 410), { count: 1500, len: 10, width: 1, jitter: 8 });
    for (let i = 0; i < 9; i++)
      k.stroke(k.shape(`M322 ${318 + i * 11} Q390 ${292 + i * 15} 486 ${284 + i * 13}`), 'rgba(150,16,26,.75)', 2.6);
    const lower = k.shape('M310 356 C300 440 330 490 385 500 C430 490 440 440 425 410 C390 420 345 400 310 356 Z');
    k.fill(lower, k.linear(300, 360, 430, 500, [[0, '#4a4440'], [0.5, '#171413'], [1, '#2b2624']]));
    const upper = k.shape('M330 236 C230 220 140 270 128 370 C124 430 140 476 168 492 C170 440 190 400 235 388 C290 378 330 396 352 388 C378 340 372 262 330 236 Z');
    k.fill(upper, k.linear(150, 250, 320, 420, [[0, '#d9cfb4'], [0.45, '#f6eed8'], [1, '#b8a98c']]));
    k.stroke(upper, '#4a3b30', 4);
    k.fill(k.shape('M128 372 C124 430 140 476 168 492 C170 448 184 414 212 396 C180 388 148 380 128 372 Z'), '#1d1714', 2);
    k.stroke(k.shape('M320 258 C250 252 180 300 165 362'), 'rgba(255,255,255,.55)', 9, 4);
    k.fill(k.ellipse(352, 268, 9, 5, -0.5), '#3a2a20');
    k.fill(k.ellipse(438, 292, 38, 38), '#f4eee2');
    k.fill(k.ellipse(438, 292, 29, 29), k.radial(438, 292, 4, 29, [[0, '#fff0a0'], [0.7, '#f2c522'], [1, '#8a6a08']]));
    k.fill(k.ellipse(438, 292, 14, 14), '#060402');
    k.glint(438, 292, 29);
    return k.cv;
  }

  /* ---------- monarch butterfly ---------- */
  function butterfly() {
    const k = kit(53, 1000, 820), { g, rr } = k;
    k.background([[0, '#9fd0e8'], [0.55, '#6aa86a'], [1, '#2c5a32']], [[252, 214, 232], [214, 116, 168], [236, 244, 170], [52, 112, 58], [180, 224, 244]], 110);
    const INK = '#17100c';
    for (const m of [-1, 1]) {
      g.save(); g.translate(500, 0); g.scale(m, 1);
      const fore = k.shape('M16 330 C90 180 250 60 430 62 C478 66 488 110 470 170 C440 290 380 372 250 388 C150 398 60 380 16 360 Z');
      const hind = k.shape('M16 372 C130 366 310 384 372 450 C420 520 370 660 270 712 C190 750 110 700 70 620 C40 550 20 450 16 372 Z');
      for (const [wing, veins, root] of [
        [hind, ['M20 390 Q180 420 360 470', 'M20 390 Q170 470 360 570', 'M20 400 Q150 530 300 690', 'M20 405 Q100 560 190 718', 'M20 410 Q50 520 90 640', 'M170 455 Q200 560 165 690'], [20, 390]],
        [fore, ['M18 345 Q200 160 440 75', 'M18 345 Q230 200 476 130', 'M18 345 Q250 250 455 225', 'M18 350 Q220 300 405 320', 'M18 355 Q170 360 300 378', 'M150 245 Q200 270 250 335', 'M215 200 Q300 215 350 300'], [20, 345]]]) {
        k.fill(wing, k.radial(root[0], root[1], 20, 470, [[0, '#8a2c06'], [0.22, '#e56a0c'], [0.6, '#ff9a1a'], [1, '#e8620a']]));
        g.save(); g.clip(wing);
        for (const v of veins) k.stroke(k.shape(v), INK, 11);
        k.stroke(wing, INK, 74);
        g.restore();
        k.stroke(wing, INK, 8);
      }
      /* white spots along the black margins */
      for (const [x, y] of [[250, 100], [300, 85], [350, 78], [398, 76], [436, 90], [455, 130], [447, 185], [430, 232], [408, 276], [380, 315], [345, 350], [300, 368],
                            [368, 478], [382, 525], [372, 575], [350, 625], [315, 670], [265, 697], [205, 708], [150, 690], [108, 648], [80, 590]]) {
        k.fill(k.ellipse(x + rr(-3, 3), y + rr(-3, 3), 9.5, 9.5), '#fdf8ee');
        k.fill(k.ellipse(x - 17, y + (y < 400 ? 14 : -12), 5, 5), '#ffe9c4');
      }
      for (const [x, y, rx, ry] of [[352, 135, 30, 17], [388, 168, 22, 14], [318, 120, 20, 12]])
        k.fill(k.ellipse(x, y, rx, ry, -0.5), '#ffc44d');
      g.restore();
    }
    const bodyShape = k.shape('M500 290 C520 300 526 330 522 350 C534 380 530 430 518 450 C522 520 512 600 500 630 C488 600 478 520 482 450 C470 430 466 380 478 350 C474 330 480 300 500 290 Z');
    k.fill(bodyShape, k.linear(470, 0, 530, 0, [[0, '#0b0705'], [0.5, '#3c2a1e'], [1, '#0b0705']]));
    for (let i = 0; i < 40; i++) k.fill(k.ellipse(500 + rr(-17, 17), rr(315, 430), 3, 3), 'rgba(250,240,225,.9)');
    k.fill(k.ellipse(500, 280, 25, 24), INK);
    for (const m of [-1, 1]) {
      k.stroke(k.shape(`M${500 + m * 10} 268 Q${500 + m * 55} 150 ${500 + m * 110} 118`), INK, 7);
      k.fill(k.ellipse(500 + m * 112, 116, 14, 9, -m * 0.5), INK);
    }
    return k.cv;
  }

  /* ---------- emperor penguin ---------- */
  function penguin() {
    const k = kit(67, 900, 1000), { blob, noise, rr } = k;
    k.background([[0, '#bfe0f4'], [0.6, '#7fb4d8'], [1, '#e8f4fb']], [[255, 255, 255], [150, 196, 228], [214, 236, 250]], 50);
    k.fill(k.shape('M-20 760 L150 620 L250 690 L370 590 L520 740 L660 610 L800 700 L920 640 L920 1000 L-20 1000 Z'), k.linear(0, 590, 0, 900, [[0, '#f5fbff'], [1, '#a9cce4']]), 6);
    const body = k.shape('M445 130 C560 130 620 225 612 330 C700 430 755 640 735 800 C718 930 600 990 450 990 C300 990 182 930 165 800 C145 640 200 430 288 330 C275 225 330 130 445 130 Z');
    const BLACK = [18, 20, 28], SLATE = [72, 86, 108], WHITE = [250, 250, 246];
    const belly = k.shape('M365 390 C420 372 480 372 535 390 C640 470 690 660 660 830 C640 945 540 975 450 975 C360 975 260 945 240 830 C210 660 260 470 365 390 Z');
    k.fur(body, [150, 130, 750, 990], (x, y) => mix(mix(BLACK, SLATE, blob(x, y, 300, 480, 130, 420, 0.25, 1) * 0.8), [42, 50, 66], noise(x / 30, y / 30) * 0.5),
      x => Math.PI / 2 + (x - 450) / 420, { count: 9000, len: 16, jitter: 10 });
    k.fur(belly, [220, 372, 690, 975], (x, y) => {
      let c = mix(WHITE, [188, 204, 222], smooth(70, 230, Math.abs(x - 450)) * 0.8);
      return mix(c, [252, 204, 72], blob(x, y, 450, 385, 130, 150, 0, 0.9) * 0.85);
    }, x => Math.PI / 2 + (x - 450) / 420, { count: 9000, len: 17, jitter: 9 });
    for (const m of [-1, 1]) {
      const patch = k.shape(`M${450 + m * 95} 210 C${450 + m * 160} 215 ${450 + m * 185} 300 ${450 + m * 130} 370 C${450 + m * 100} 405 ${450 + m * 40} 430 ${450 + m * 30} 420 C${450 + m * 95} 360 ${450 + m * 120} 290 ${450 + m * 95} 210 Z`);
      k.fill(patch, k.linear(0, 215, 0, 420, [[0, '#ff9d12'], [0.55, '#ffc62e'], [1, '#ffe9a0']]), 3);
      const flipper = k.shape(`M${450 + m * 178} 450 C${450 + m * 262} 540 ${450 + m * 318} 720 ${450 + m * 318} 838 C${450 + m * 262} 830 ${450 + m * 228} 720 ${450 + m * 205} 610 Z`);
      k.fill(flipper, k.linear(450, 0, 450 + m * 320, 0, [[0, '#0c0e14'], [0.75, '#232a3a'], [1, '#62748e']]));
      const ex = 450 + m * 62;
      k.fill(k.ellipse(ex, 215, 22, 21), '#4a372c');
      k.fill(k.ellipse(ex, 215, 14, 14), '#050406');
      k.glint(ex, 215, 21);
    }
    const beak = k.shape('M414 232 C430 215 470 215 486 232 C480 290 466 342 450 380 C434 342 420 290 414 232 Z');
    k.fill(beak, k.linear(414, 0, 486, 0, [[0, '#1c1c22'], [0.45, '#4c4c58'], [1, '#101014']]));
    for (const m of [-1, 1]) k.stroke(k.shape(`M${450 + m * 27} 252 Q${450 + m * 17} 310 ${450 + m * 4} 362`), '#ff8a3a', 9);
    for (const x of [360, 540]) {
      k.fill(k.ellipse(x, 975, 74, 25), '#2a2d36');
      for (const dx of [-45, 0, 45]) k.stroke(k.shape(`M${x + dx} 975 L${x + dx * 1.25} 996`), '#15161c', 14);
    }
    for (let i = 0; i < 160; i++) k.fill(k.ellipse(rr(0, 900), rr(0, 1000), rr(2, 6), rr(2, 6)), `rgba(255,255,255,${rr(0.4, 0.9)})`, 1);
    return k.cv;
  }

  /* ---------- sunset over a mountain lake ---------- */
  function sunset() {
    const k = kit(79, 1200, 900), { g, noise, rr } = k;
    const horizon = 590;
    g.fillStyle = k.linear(0, 0, 0, horizon, [[0, '#1d1a4e'], [0.3, '#5a2a78'], [0.55, '#c0427a'], [0.75, '#f6714a'], [0.9, '#ffac42'], [1, '#ffd978']]);
    g.fillRect(0, 0, 1200, horizon);
    for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(255,255,255,${rr(0.2, 0.85)})`; g.fillRect(rr(0, 1200), rr(0, 170), 2.6, 2.6); }
    g.fillStyle = k.radial(640, 430, 40, 330, [[0, 'rgba(255,238,170,.95)'], [0.3, 'rgba(255,180,90,.5)'], [1, 'rgba(255,150,80,0)']]);
    g.fillRect(0, 0, 1200, horizon);
    k.fill(k.ellipse(640, 430, 72, 72), '#fff3c4', 1.5);
    for (let i = 0; i < 34; i++) {
      const y = rr(80, 420), x = rr(-60, 1150);
      k.fill(k.ellipse(x, y, rr(50, 190), rr(5, 15)), y > 260 ? 'rgba(255,170,110,.55)' : 'rgba(150,70,140,.5)', 6);
    }
    const ridge = (base, height, scale, colour, offset) => {
      g.beginPath(); g.moveTo(0, horizon);
      for (let x = 0; x <= 1200; x += 6) {
        const n = noise(x / scale + offset, offset) * 0.7 + noise(x / (scale / 3.4) + offset, 7) * 0.22 + noise(x / (scale / 11), 13) * 0.08;
        const dip = 1 - 0.55 * Math.exp(-(((x - 640) / 210) ** 2));
        g.lineTo(x, base - n * height * dip);
      }
      g.lineTo(1200, horizon); g.closePath(); g.fillStyle = colour; g.fill();
    };
    ridge(560, 340, 210, '#8c4a7c', 2.3);
    ridge(578, 260, 170, '#5d2f66', 9.1);
    ridge(596, 170, 140, '#33204a', 17.7);
    /* the lake mirrors the sky */
    const copy = document.createElement('canvas');
    copy.width = 1200; copy.height = horizon;
    copy.getContext('2d').drawImage(k.cv, 0, 0, 1200, horizon, 0, 0, 1200, horizon);
    g.save(); g.translate(0, horizon * 2); g.scale(1, -1); g.drawImage(copy, 0, 0); g.restore();
    g.fillStyle = 'rgba(20,14,56,.34)'; g.fillRect(0, horizon, 1200, 900 - horizon);
    for (let i = 0; i < 260; i++) {
      const y = rr(horizon + 6, 900), near = Math.abs(rr(-1, 1)) < 0.5;
      const x = near ? 640 + rr(-70, 70) * (1 + (y - horizon) / 150) : rr(0, 1200);
      g.fillStyle = near ? `rgba(255,214,130,${rr(0.35, 0.9)})` : `rgba(18,12,46,${rr(0.15, 0.45)})`;
      g.fillRect(x - rr(10, 45), y, rr(20, 90), rr(2, 5));
    }
    const pine = (x, y, h) => {
      g.fillStyle = '#0b0716';
      g.fillRect(x - h * 0.018, y - h * 0.15, h * 0.036, h * 0.17);
      for (let i = 0; i < 9; i++) {
        const t = i / 9, w = h * 0.25 * (1 - t * 0.85), yy = y - h * 0.08 - t * h * 0.86;
        g.beginPath(); g.moveTo(x, yy - h * 0.17); g.lineTo(x + w, yy + rr(-4, 8)); g.lineTo(x - w, yy + rr(-4, 8)); g.fill();
      }
    };
    k.fill(k.shape('M-20 900 L-20 800 C120 760 250 830 400 900 Z M800 900 C950 820 1080 750 1220 780 L1220 900 Z'), '#0b0716');
    for (const [x, y, h] of [[55, 830, 440], [150, 845, 300], [235, 872, 200], [1150, 815, 470], [1055, 842, 320], [975, 875, 190]]) pine(x, y, h);
    for (const [x, y, s] of [[380, 230, 1], [425, 255, 0.75], [350, 270, 0.6], [830, 180, 0.8]])
      k.stroke(k.shape(`M${x - 26 * s} ${y - 9 * s} Q${x - 10 * s} ${y - 14 * s} ${x} ${y} Q${x + 10 * s} ${y - 14 * s} ${x + 26 * s} ${y - 9 * s}`), '#241338', 6 * s);
    return k.cv;
  }

  /* ---------- Saturn ---------- */
  function saturn() {
    const k = kit(97, 1100, 850), { g, noise, rr } = k;
    g.fillStyle = k.linear(0, 0, 1100, 850, [[0, '#070a1c'], [0.5, '#0d0f2a'], [1, '#05060f']]);
    g.fillRect(0, 0, 1100, 850);
    for (const [x, y, r, c] of [[180, 650, 330, '110,46,150'], [930, 160, 300, '26,100,160'], [700, 760, 260, '150,40,100'], [260, 120, 240, '30,70,150']]) {
      g.fillStyle = k.radial(x, y, 0, r, [[0, `rgba(${c},.45)`], [1, `rgba(${c},0)`]]);
      g.fillRect(0, 0, 1100, 850);
    }
    for (let i = 0; i < 420; i++) {
      const r = rr(0.8, 2.2);
      k.fill(k.ellipse(rr(0, 1100), rr(0, 850), r, r), `rgba(${rr(200, 255) | 0},${rr(210, 255) | 0},255,${rr(0.35, 1)})`);
    }
    for (const [x, y, r] of [[120, 160, 24], [980, 700, 30], [890, 90, 18], [90, 470, 15]]) {
      g.fillStyle = k.radial(x, y, 0, r, [[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(210,230,255,.8)'], [1, 'rgba(160,200,255,0)']]);
      g.fillRect(x - r, y - r, r * 2, r * 2);
      k.stroke(k.shape(`M${x - r * 1.5} ${y} L${x + r * 1.5} ${y} M${x} ${y - r * 1.5} L${x} ${y + r * 1.5}`), 'rgba(220,235,255,.6)', 2);
    }
    const CX = 550, CY = 425, R = 225, TILT = -0.3;
    const bands = [[0, [150, 112, 84]], [0.12, [196, 160, 112]], [0.24, [232, 204, 150]], [0.34, [190, 142, 96]], [0.45, [244, 222, 172]], [0.55, [214, 176, 122]],
                   [0.63, [250, 232, 190]], [0.72, [186, 136, 96]], [0.83, [222, 190, 138]], [1, [132, 108, 96]]];
    const rings = front => {
      g.save(); g.translate(CX, CY); g.rotate(TILT);
      g.beginPath(); g.rect(-600, front ? 0 : -400, 1200, 400); g.clip();
      for (let r = 290; r < 470; r += 3) {
        if (r > 402 && r < 418) continue;            /* the dark gap in the rings */
        const n = noise(r / 7, 3), shade = mix([128, 104, 88], [246, 226, 188], n);
        g.strokeStyle = rgb(shade, r < 312 ? 0.35 : r > 450 ? 0.5 : 0.62 + n * 0.35);
        g.lineWidth = 3.6;
        g.beginPath(); g.ellipse(0, 0, r, r * 0.29, 0, 0, TAU); g.stroke();
      }
      g.restore();
    };
    rings(false);
    g.save();
    g.beginPath(); g.arc(CX, CY, R, 0, TAU); g.clip();
    g.translate(CX, CY); g.rotate(TILT);
    for (let y = -R; y <= R; y += 3) {
      const t = (y + R) / (2 * R) + (noise(y / 19, 1) - 0.5) * 0.05;
      let i = 1; while (i < bands.length - 1 && bands[i][0] < t) i++;
      const [a, ca] = bands[i - 1], [b, cb] = bands[i];
      g.fillStyle = rgb(mix(ca, cb, smooth(0, 1, (t - a) / (b - a))));
      g.fillRect(-R - 4, y, 2 * R + 8, 3.6);
    }
    k.stroke(k.shape(`M-240 ${R * 0.05} Q0 ${R * 0.62} 240 ${R * 0.05}`), 'rgba(40,22,30,.45)', 34, 7);   /* shadow of the rings */
    g.restore();
    g.save();
    g.beginPath(); g.arc(CX, CY, R, 0, TAU); g.clip();
    g.fillStyle = k.radial(CX - 95, CY - 100, 30, R * 1.9, [[0, 'rgba(255,248,230,.22)'], [0.3, 'rgba(0,0,0,0)'], [0.62, 'rgba(8,6,20,.62)'], [1, 'rgba(4,3,12,.95)']]);
    g.fillRect(CX - R, CY - R, R * 2, R * 2);
    g.restore();
    rings(true);
    k.fill(k.ellipse(905, 640, 46, 46), k.radial(890, 626, 3, 64, [[0, '#e9e4da'], [0.5, '#9b958d'], [1, '#201e22']]));
    return k.cv;
  }

  return { panda, fox, owl, macaw, butterfly, penguin, sunset, saturn };
})();
