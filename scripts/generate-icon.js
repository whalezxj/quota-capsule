// Generate a simple capsule/pill icon PNG for the system tray
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Add filter byte (0) before each scanline
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter type 0
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Draw the tray icon: solid rounded-square badge with a bright capsule inside.
// Rendered at 4x resolution then downsampled for smooth anti-aliasing.
function drawIcon(size) {
  const SS = 4; // supersampling factor
  const S = size * SS;
  const buf = Buffer.alloc(S * S * 4);
  const cx = S / 2;
  const cy = S / 2;
  const radius = S * 0.2; // badge corner radius

  // Capsule geometry (fill most of the badge)
  const rx = S * 0.42;
  const ry = S * 0.26;
  const ringW = S * 0.13;

  const inRoundedRect = (x, y) => {
    const rxL = radius, ryL = radius;
    const px = Math.max(rxL, Math.min(S - rxL, x));
    const py = Math.max(ryL, Math.min(S - ryL, y));
    return Math.hypot(x - px, y - py) <= radius;
  };

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const idx = (y * S + x) * 4;
      if (!inRoundedRect(x, y)) continue;

      // Badge background: dark slate
      buf[idx] = 30; buf[idx + 1] = 41; buf[idx + 2] = 59; buf[idx + 3] = 255;

      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const ellipse = dx * dx + dy * dy;
      const innerEllipse = ((x - cx) / (rx - ringW)) ** 2 + ((y - cy) / (ry - ringW * 0.8)) ** 2;

      if (ellipse <= 1 && innerEllipse > 1) {
        buf[idx] = 52; buf[idx + 1] = 211; buf[idx + 2] = 153; buf[idx + 3] = 255; // bright emerald
      } else if (innerEllipse <= 1) {
        buf[idx] = 250; buf[idx + 1] = 250; buf[idx + 2] = 250; buf[idx + 3] = 255; // white core
      }
    }
  }

  // Downsample 4x4 blocks -> 1 pixel (box filter)
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const sIdx = ((y * SS + sy) * S + (x * SS + sx)) * 4;
          r += buf[sIdx]; g += buf[sIdx + 1]; b += buf[sIdx + 2]; a += buf[sIdx + 3];
        }
      }
      const n = SS * SS;
      const oIdx = (y * size + x) * 4;
      out[oIdx] = Math.round(r / n);
      out[oIdx + 1] = Math.round(g / n);
      out[oIdx + 2] = Math.round(b / n);
      out[oIdx + 3] = Math.round(a / n);
    }
  }
  return out;
}

const size = 64;
const rgba = drawIcon(size);
const png = encodePNG(size, size, rgba);
const outPath = path.join(__dirname, 'assets', 'tray-icon.png');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, png);
console.log('Wrote', outPath, png.length, 'bytes');
console.log('base64:', png.toString('base64'));
