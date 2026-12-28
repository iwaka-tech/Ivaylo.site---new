// Draws the site's icon, the planet from the home page, as public/favicon.png, favicon.ico and apple-touch-icon.png.
// Usage: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const NIGHT = [7, 8, 15], CYAN = [79, 209, 232], VIOLET = [91, 76, 220], RING = [238, 240, 246];
const TILT = -0.42, PLANET = 0.29, RING_WIDTH = 0.45, RING_HEIGHT = 0.13, RING_LINE = 0.052;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** The colour at a point; the picture goes from -0.5 to 0.5. */
function colour(x, y) {
  const u = x * Math.cos(TILT) + y * Math.sin(TILT);
  const v = y * Math.cos(TILT) - x * Math.sin(TILT);
  const inside = (w, h) => (u / w) ** 2 + (v / h) ** 2 <= 1;
  const onRing = inside(RING_WIDTH, RING_HEIGHT) && !inside(RING_WIDTH - RING_LINE, RING_HEIGHT - RING_LINE);
  const onPlanet = Math.hypot(x, y) <= PLANET;
  if (onRing && (v > 0 || !onPlanet)) return RING; // the far half passes behind the planet
  return onPlanet ? mix(CYAN, VIOLET, Math.min(1, Math.max(0, (x + y) / (2 * PLANET) + 0.5))) : NIGHT;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size, samples = 6) {
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sum = [0, 0, 0];
    for (let i = 0; i < samples ** 2; i++) {
      const c = colour((x + (i % samples + 0.5) / samples) / size - 0.5, (y + (Math.floor(i / samples) + 0.5) / samples) / size - 0.5);
      for (let k = 0; k < 3; k++) sum[k] += c[k];
    }
    sum.forEach((v, k) => { rows[y * (size * 3 + 1) + 1 + x * 3 + k] = Math.round(v / samples ** 2); });
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2], 8); // 8 bits, RGB
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** An .ico file is a list of PNG pictures. */
function ico(sizes) {
  const pictures = sizes.map((size) => png(size));
  const list = Buffer.alloc(6 + 16 * sizes.length);
  list.writeUInt16LE(1, 2);
  list.writeUInt16LE(sizes.length, 4);
  let offset = list.length;
  pictures.forEach((picture, i) => {
    const at = 6 + 16 * i;
    list.set([sizes[i], sizes[i]], at);
    list.writeUInt16LE(1, at + 4);
    list.writeUInt16LE(24, at + 6);
    list.writeUInt32LE(picture.length, at + 8);
    list.writeUInt32LE(offset, at + 12);
    offset += picture.length;
  });
  return Buffer.concat([list, ...pictures]);
}

writeFileSync('public/favicon.png', png(192));
writeFileSync('public/apple-touch-icon.png', png(180));
writeFileSync('public/favicon.ico', ico([16, 32, 48]));
