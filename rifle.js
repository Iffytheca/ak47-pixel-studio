/* The pixel: the AK-47 photo, laid over a tile and tinted to the pixel's colour.
   A pixel is a flat fill plus one see-through copy of the photo on top, so any colour is instant. */
const RIFLE = (() => {
  const W = 512, H = 256;                      /* master tile, twice as wide as tall */
  const BACKDROP = [13, 15, 17];               /* behind "Rifles only" */
  const layers = {};                           /* kind -> the same layer at 512, 256, 128, 64 wide */
  const small = {};                            /* raw bytes of a layer at overview size */
  let darkGain = 1.1, lightPull = 0.07;

  const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
  const clip = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;

  async function load() {
    const photo = new Image();
    photo.src = AK_PHOTO;
    await photo.decode();
    const tile = canvas(W, H), g = tile.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    const w = W * 0.98, h = w * photo.naturalHeight / photo.naturalWidth;
    g.drawImage(photo, (W - w) / 2, (H - h) / 2, w, h);
    const d = g.getImageData(0, 0, W, H).data;

    /* m = how much of the pixel is rifle, s = how bright the photo is there (0 to 1) */
    const n = W * H, m = new Float32Array(n), s = new Float32Array(n), seen = new Float64Array(256);
    let total = 0;
    for (let i = 0; i < n; i++) {
      m[i] = d[i * 4 + 3] / 255;
      s[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
      if (m[i]) { seen[Math.round(s[i] * 255)] += m[i]; total += m[i]; }
    }
    const percentile = p => { let sum = 0; for (let v = 0; v < 256; v++) if ((sum += seen[v]) >= total * p) return v / 255; return 1; };
    const lo = percentile(0.03), hi = percentile(0.97);
    let sumS = 0;
    for (let i = 0; i < n; i++) {
      s[i] = Math.max(0, Math.min(1, (s[i] - lo) / (hi - lo)));
      sumS += s[i] * m[i];
    }
    const mean = sumS / total, cover = total / n;

    /* a darker rifle needs a slightly brighter tile (and a lighter rifle a dimmer one),
       so that from far away the pixel still averages to its true colour */
    const dark = v => 0.2 + 0.64 * v, light = v => 0.08 + 0.46 * v;
    darkGain = (1 - cover * dark(mean)) / (1 - cover);
    lightPull = light(mean) * cover / (1 - cover);

    const paint = fn => {
      const c = canvas(W, H), cg = c.getContext('2d'), img = cg.createImageData(W, H);
      for (let i = 0; i < n; i++) img.data.set(fn(m[i], s[i]), i * 4);
      cg.putImageData(img, 0, 0);
      const chain = [c];
      while (chain[chain.length - 1].width > 64) {
        const from = chain[chain.length - 1], half = canvas(from.width / 2, from.height / 2);
        const hg = half.getContext('2d');
        hg.imageSmoothingQuality = 'high';
        hg.drawImage(from, 0, 0, half.width, half.height);
        chain.push(half);
      }
      return chain;
    };
    layers.dark = paint((a, v) => [0, 0, 0, 255 * a * (1 - dark(v) / darkGain)]);
    layers.light = paint((a, v) => [255, 255, 255, 255 * a * (light(v) + lightPull) / (1 + lightPull)]);
    layers.bare = paint((a, v) => {
      const keep = a * Math.min(1, 0.42 + 0.78 * v), alpha = 1 - keep;
      const back = alpha ? (1 - a) / alpha : 0;
      return [BACKDROP[0] * back, BACKDROP[1] * back, BACKDROP[2] * back, 255 * alpha];
    });
  }

  /* for a colour: what to fill the tile with, and which layer goes over it */
  function tile(r, g, b, look) {
    if (look === 'bare') {
      const lift = v => clip(v * 1.45 + 20);
      return [[lift(r), lift(g), lift(b)], 'bare'];
    }
    if (0.299 * r + 0.587 * g + 0.114 * b > 50)
      return [[clip(r * darkGain), clip(g * darkGain), clip(b * darkGain)], 'dark'];
    const dim = v => clip(v - (255 - v) * lightPull);
    return [[dim(r), dim(g), dim(b)], 'light'];
  }
  /* the smallest copy that is still at least as wide as it will be drawn */
  function layer(kind, width) {
    const chain = layers[kind];
    for (let i = chain.length - 1; i > 0; i--) if (chain[i].width >= width) return chain[i];
    return chain[0];
  }
  function bytes(kind, width, height) {
    const key = kind + width;
    if (small[key]) return small[key];
    const c = canvas(width, height), g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(layer(kind, 64), 0, 0, width, height);
    return small[key] = g.getImageData(0, 0, width, height).data;
  }

  return { load, tile, layer, bytes };
})();
