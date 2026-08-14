// Automated screenshot capture for README assets.
// Activated only when QC_CAPTURE=1 — runs the real app, drives every UI state
// (capsule / dashboard tabs / edge dock), captures the transparent window and
// composites it onto a generated wallpaper background.

import { BrowserWindow, screen } from 'electron';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';

// ---------- PNG encoding (same technique as scripts/generate-icon.js) ----------
function crc32(buf: Buffer): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(width: number, height: number, rgba: Buffer): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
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

// ---------- Wallpaper background ----------
function mix(a: number[], b: number[], t: number): number[] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Deep-blue diagonal gradient + two very soft glows (emerald top-left, sky bottom-right)
function makeWallpaper(w: number, h: number): Buffer {
  const rgba = Buffer.alloc(w * h * 4);
  const top = [15, 23, 42]; // #0f172a
  const bottom = [30, 41, 59]; // #1e293b
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = clamp01(0.35 * (x / w) + 0.65 * (y / h));
      let c = mix(top, bottom, t);
      // soft emerald glow near top-left
      const d1 = Math.hypot((x - w * 0.18) / (w * 0.55), (y - h * 0.12) / (h * 0.55));
      const g1 = Math.max(0, 1 - d1);
      c = mix(c, [16, 185, 129], g1 * g1 * 0.07);
      // soft sky glow near bottom-right
      const d2 = Math.hypot((x - w * 0.85) / (w * 0.55), (y - h * 0.9) / (h * 0.55));
      const g2 = Math.max(0, 1 - d2);
      c = mix(c, [56, 189, 248], g2 * g2 * 0.07);
      const i = (y * w + x) * 4;
      rgba[i] = Math.round(c[0]);
      rgba[i + 1] = Math.round(c[1]);
      rgba[i + 2] = Math.round(c[2]);
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

// Alpha-blend BGRA capture (from nativeImage.toBitmap()) onto RGBA wallpaper
function compositeOnWallpaper(
  wallpaper: Buffer, W: number, H: number,
  capture: Buffer, cw: number, ch: number,
  offX: number, offY: number,
): void {
  for (let y = 0; y < ch; y++) {
    const dy = offY + y;
    if (dy < 0 || dy >= H) continue;
    for (let x = 0; x < cw; x++) {
      const dx = offX + x;
      if (dx < 0 || dx >= W) continue;
      const si = (y * cw + x) * 4;
      const a = capture[si + 3] / 255;
      if (a === 0) continue;
      const di = (dy * W + dx) * 4;
      const r = capture[si + 2], g = capture[si + 1], b = capture[si]; // BGRA -> RGB
      wallpaper[di] = Math.round(wallpaper[di] * (1 - a) + r * a);
      wallpaper[di + 1] = Math.round(wallpaper[di + 1] * (1 - a) + g * a);
      wallpaper[di + 2] = Math.round(wallpaper[di + 2] * (1 - a) + b * a);
      wallpaper[di + 3] = 255;
    }
  }
}

// ---------- Capture orchestration ----------
export interface CaptureContext {
  win: BrowserWindow;
  outDir: string;
  expand: (expanded: boolean) => void; // main.ts: resize window + notify renderer
  forceDock: () => void;               // main.ts: set hidden-edge state + notify renderer
  stopTimers: () => void;              // main.ts: stop mouse-poll & refresh timers
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function waitDataReady(ctx: CaptureContext, timeoutMs: number): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ready = await ctx.win.webContents.executeJavaScript(
        `(() => { const t = document.body.innerText || ''; return t.includes('%') && !t.includes('计算中'); })()`
      );
      if (ready) return;
    } catch { /* window still loading */ }
    await sleep(600);
  }
}

async function clickButtonByText(ctx: CaptureContext, text: string): Promise<void> {
  await ctx.win.webContents.executeJavaScript(`(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const b = btns.find(el => (el.textContent || '').includes(${JSON.stringify(text)}));
    if (b) b.click();
  })()`);
}

interface SnapOpts {
  pad: number;               // logical px padding around the window content
  crop?: { x: number; y: number; w: number; h: number }; // logical crop inside capture
  canvas?: { w: number; h: number }; // logical canvas override (dock shot)
  align?: 'center' | 'right-edge';
}

async function snap(ctx: CaptureContext, name: string, opts: SnapOpts): Promise<void> {
  const img = await ctx.win.webContents.capturePage();
  const size = img.getSize();
  const bitmap = img.toBitmap(); // BGRA, physical pixels
  // scale factor between physical capture pixels and logical window CSS pixels
  const logicalW = ctx.win.getBounds().width;
  const s = size.width / logicalW;

  let cap = bitmap, cw = size.width, ch = size.height, cropX = 0, cropY = 0;
  if (opts.crop) {
    const cx = Math.round(opts.crop.x * s), cy = Math.round(opts.crop.y * s);
    const cwpx = Math.round(opts.crop.w * s), chpx = Math.round(opts.crop.h * s);
    const out = Buffer.alloc(cwpx * chpx * 4);
    for (let y = 0; y < chpx; y++) {
      bitmap.copy(out, y * cwpx * 4, ((cy + y) * size.width + cx) * 4, ((cy + y) * size.width + cx + cwpx) * 4);
    }
    cap = out; cw = cwpx; ch = chpx; cropX = cx; cropY = cy;
  }
  void cropX; void cropY;

  const pad = Math.round(opts.pad * s);
  const W = opts.canvas ? Math.round(opts.canvas.w * s) : cw + pad * 2;
  const H = opts.canvas ? Math.round(opts.canvas.h * s) : ch + pad * 2;
  const wallpaper = makeWallpaper(W, H);
  const offX = opts.align === 'right-edge' ? W - pad - cw : Math.round((W - cw) / 2);
  const offY = Math.round((H - ch) / 2);
  compositeOnWallpaper(wallpaper, W, H, cap, cw, ch, offX, offY);
  const png = encodePNG(W, H, wallpaper);
  fs.writeFileSync(path.join(ctx.outDir, name), png);
  console.log(`[capture] saved ${name} (${W}x${H})`);
}

export async function runCaptureSequence(ctx: CaptureContext): Promise<void> {
  console.log('[capture] starting automated screenshot sequence...');
  ctx.stopTimers();
  ctx.win.setOpacity(1); // ignore user transparency for clean shots
  fs.mkdirSync(ctx.outDir, { recursive: true });

  // Center the window on the primary display for a stable run
  const wa = screen.getPrimaryDisplay().workArea;
  ctx.win.setPosition(wa.x + Math.round((wa.width - ctx.win.getBounds().width) / 2), wa.y + 60);

  // 0. Wait for real quota data (codex parse + gemini/agy)
  await waitDataReady(ctx, 30000);
  await sleep(1200);

  // 1. Capsule
  await snap(ctx, 'capsule.png', { pad: 56 });

  // 2. Expanded dashboard — overview tab
  ctx.expand(true);
  await sleep(2800);
  await snap(ctx, 'dashboard-overview.png', { pad: 44 });

  // 3. Codex details tab
  await clickButtonByText(ctx, 'Codex 详情');
  await sleep(2200);
  await snap(ctx, 'dashboard-codex.png', { pad: 44 });

  // 4. Gemini details tab
  await clickButtonByText(ctx, 'Gemini 详情');
  await sleep(2200);
  await snap(ctx, 'dashboard-gemini.png', { pad: 44 });

  // 5. Settings tab
  await clickButtonByText(ctx, '设置');
  await sleep(1500);
  await snap(ctx, 'settings.png', { pad: 44 });

  // 6. Edge dock (collapse first, then force hidden-right state)
  ctx.expand(false);
  await sleep(1200);
  ctx.forceDock();
  await sleep(1000);
  // Dock circle (edge='right') sits at the LEFT side of the 360x145 window.
  // Crop a strip around it and place it near the right edge of a wide wallpaper.
  await snap(ctx, 'dock.png', {
    pad: 40,
    crop: { x: 0, y: 26, w: 84, h: 92 },
    canvas: { w: 300, h: 190 },
    align: 'right-edge',
  });

  console.log('[capture] all screenshots saved to', ctx.outDir);
}
