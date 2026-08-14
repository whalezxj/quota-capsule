// Quota Capsule icon generator
// Renders a dark rounded-square badge with two capsule progress bars
// (top emerald = Codex, bottom sky-blue = Gemini) using SDF anti-aliasing.
// Outputs: tray ICO/PNG + app icon ICO/PNG for electron-builder.

const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

// ---------- PNG encoding ----------
function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- ICO container (PNG-in-ICO, Vista+) ----------
function encodeICO(pngsBySize) {
  const entries = Object.entries(pngsBySize).map(([size, png]) => ({ size: +size, png }));
  entries.sort((a, b) => a.size - b.size);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);            // reserved
  header.writeUInt16LE(1, 2);            // type: icon
  header.writeUInt16LE(entries.length, 4);
  let offset = 6 + entries.length * 16;
  const dirBufs = [];
  for (const e of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = e.size >= 256 ? 0 : e.size; // width (0 = 256)
    dir[1] = e.size >= 256 ? 0 : e.size; // height
    dir.writeUInt16LE(1, 4);             // planes
    dir.writeUInt16LE(32, 6);            // bpp
    dir.writeUInt32LE(e.png.length, 8);
    dir.writeUInt32LE(offset, 12);
    offset += e.png.length;
    dirBufs.push(dir);
  }
  return Buffer.concat([header, ...dirBufs, ...entries.map(e => e.png)]);
}

// ---------- SDF helpers ----------
const clamp01 = v => Math.max(0, Math.min(1, v));
// d is in unit space; S is the supersample resolution -> falloff ≈ 1 supersample px
const coverage = (d, S) => clamp01(0.5 - d * S);

function sdRoundRect(px, py, hw, hh, r) {
  const qx = Math.abs(px) - (hw - r);
  const qy = Math.abs(py) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdCapsule(px, py, hw, hh) {
  return sdRoundRect(px, py, hw, hh, Math.min(hh, hw));
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// ---------- Icon rendering ----------
// All coordinates in unit space (icon spans [-0.5, 0.5]).
const BADGE_HW = 0.5;
const BADGE_R = 0.21;
const PILL_HW = 0.335;
const PILL_HH = 0.092;
const TOP_Y = -0.155;
const BOTTOM_Y = 0.155;
const TOP_FILL = 0.62;    // Codex usage shown
const BOTTOM_FILL = 0.8;  // Gemini usage shown

const C = {
  badgeTop: [30, 41, 59],      // #1e293b
  badgeBottom: [15, 23, 42],   // #0f172a
  rim: [51, 65, 85],           // #334155
  emerald: [52, 211, 153],     // #34d399
  emeraldTrack: [12, 53, 41],
  sky: [56, 189, 248],         // #38bdf8
  skyTrack: [12, 44, 66],
};

function renderIcon(size) {
  const SS = Math.max(4, Math.round(320 / size)); // supersampling
  const S = size * SS;
  const px = Buffer.alloc(size * size * 4);
  const acc = new Float64Array(size * size * 4);

  for (let sy = 0; sy < S; sy++) {
    const uy = (sy + 0.5) / S - 0.5;
    for (let sx = 0; sx < S; sx++) {
      const ux = (sx + 0.5) / S - 0.5;

      let r = 0, g = 0, b = 0, a = 0;

      // Badge
      const dBadge = sdRoundRect(ux, uy, BADGE_HW, BADGE_HW, BADGE_R);
      const covBadge = coverage(dBadge, S);
      if (covBadge > 0) {
        let col = mix(C.badgeTop, C.badgeBottom, clamp01(uy + 0.5));
        // subtle smooth inner rim ~0.028 units inside the edge
        const rimCov = coverage(Math.abs(dBadge + 0.028) - 0.012, S) * 0.4;
        col = mix(col, C.rim, rimCov);
        r = col[0]; g = col[1]; b = col[2]; a = 255;

        // Top pill (Codex, emerald)
        const dTop = sdCapsule(ux, uy - TOP_Y, PILL_HW, PILL_HH);
        if (dTop < 0) {
          const fillEdge = -PILL_HW + (PILL_HW * 2) * TOP_FILL;
          r = C.emeraldTrack[0]; g = C.emeraldTrack[1]; b = C.emeraldTrack[2];
          if (ux <= fillEdge) { r = C.emerald[0]; g = C.emerald[1]; b = C.emerald[2]; }
        } else {
          const covTop = coverage(dTop, S);
          if (covTop > 0) {
            r = r * (1 - covTop) + C.emeraldTrack[0] * covTop;
            g = g * (1 - covTop) + C.emeraldTrack[1] * covTop;
            b = b * (1 - covTop) + C.emeraldTrack[2] * covTop;
          }
        }

        // Bottom pill (Gemini, sky)
        const dBot = sdCapsule(ux, uy - BOTTOM_Y, PILL_HW, PILL_HH);
        if (dBot < 0) {
          const fillEdge = -PILL_HW + (PILL_HW * 2) * BOTTOM_FILL;
          r = C.skyTrack[0]; g = C.skyTrack[1]; b = C.skyTrack[2];
          if (ux <= fillEdge) { r = C.sky[0]; g = C.sky[1]; b = C.sky[2]; }
        } else {
          const covBot = coverage(dBot, S);
          if (covBot > 0) {
            r = r * (1 - covBot) + C.skyTrack[0] * covBot;
            g = g * (1 - covBot) + C.skyTrack[1] * covBot;
            b = b * (1 - covBot) + C.skyTrack[2] * covBot;
          }
        }
      }

      const cell = ((Math.floor(sy / SS)) * size + Math.floor(sx / SS)) * 4;
      acc[cell] += r * covBadge;
      acc[cell + 1] += g * covBadge;
      acc[cell + 2] += b * covBadge;
      acc[cell + 3] += 255 * covBadge;
    }
  }

  const n = SS * SS;
  for (let i = 0; i < size * size; i++) {
    const aAcc = acc[i * 4 + 3];
    if (aAcc > 0) {
      // coverage-weighted average color (aAcc/255 === sum of coverages)
      const covSum = aAcc / 255;
      px[i * 4] = Math.round(acc[i * 4] / covSum);
      px[i * 4 + 1] = Math.round(acc[i * 4 + 1] / covSum);
      px[i * 4 + 2] = Math.round(acc[i * 4 + 2] / covSum);
    }
    px[i * 4 + 3] = Math.round(aAcc / n);
  }
  return px;
}

// ---------- Output ----------
const root = path.join(__dirname, '..');
const assetsDir = path.join(root, 'assets');
const buildDir = path.join(root, 'build');
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(buildDir, { recursive: true });

console.log('Rendering tray icon sizes...');
const traySizes = [16, 20, 24, 32, 40, 48, 64];
const trayPngs = {};
for (const s of traySizes) trayPngs[s] = encodePNG(s, s, renderIcon(s));

const trayIco = encodeICO(trayPngs);
fs.writeFileSync(path.join(assetsDir, 'tray-icon.ico'), trayIco);
fs.writeFileSync(path.join(assetsDir, 'tray-icon.png'), trayPngs[64]);
console.log('  assets/tray-icon.ico', trayIco.length, 'bytes');
console.log('  assets/tray-icon.png');

console.log('Rendering app icon sizes...');
const appSizes = [16, 24, 32, 48, 64, 128, 256];
const appPngs = {};
for (const s of appSizes) appPngs[s] = encodePNG(s, s, renderIcon(s));

const appIco = encodeICO(appPngs);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), appIco);
fs.writeFileSync(path.join(buildDir, 'icon.png'), appPngs[256]);
fs.writeFileSync(path.join(assetsDir, 'icon-preview.png'), appPngs[256]);
console.log('  build/icon.ico', appIco.length, 'bytes');
console.log('  build/icon.png (256x256)');
console.log('Done.');
