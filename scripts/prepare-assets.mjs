import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = path.resolve(import.meta.dirname, '..');
const srcFontsDir = path.join(rootDir, 'node_modules', 'mathlive', 'fonts');
const destFontsDir = path.join(rootDir, 'public', 'mathlive-fonts');
const destIconsDir = path.join(rootDir, 'public', 'icons');
const publicDir = path.join(rootDir, 'public');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyMathLiveFonts() {
  if (!fs.existsSync(srcFontsDir)) {
    throw new Error(`MathLive fonts directory not found: ${srcFontsDir}`);
  }
  ensureDir(destFontsDir);
  const existing = fs.readdirSync(destFontsDir);
  for (const file of existing) {
    fs.unlinkSync(path.join(destFontsDir, file));
  }
  const files = fs.readdirSync(srcFontsDir).filter((f) => /\.(woff2?|ttf|otf)$/i.test(f));
  for (const file of files) {
    fs.copyFileSync(path.join(srcFontsDir, file), path.join(destFontsDir, file));
  }
  console.log(`[prepare-assets] Copied ${files.length} MathLive font files to public/mathlive-fonts/`);
}

// CRC32 table for valid PNG chunks
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function renderCalculatorIconPng(size, maskable = false) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const pad = maskable ? size * 0.14 : size * 0.06;
  const x0 = pad;
  const y0 = pad;
  const w = size - pad * 2;
  const h = size - pad * 2;
  const radius = size * (maskable ? 0.14 : 0.2);

  function inRoundedRect(px, py, rx, ry, rw, rh, r) {
    if (px < rx || px > rx + rw || py < ry || py > ry + rh) return false;
    const cx = Math.min(Math.max(px, rx + r), rx + rw - r);
    const cy = Math.min(Math.max(py, ry + r), ry + rh - r);
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy <= r * r;
  }

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const t = (x + y) / (2 * size);
      // Deep slate-cyan gradient background
      let r = Math.round(15 + t * 18);
      let g = Math.round(28 + t * 34);
      let b = Math.round(46 + t * 48);
      let a = 255;

      if (!maskable && !inRoundedRect(x, y, x0, y0, w, h, radius)) {
        a = 0;
      } else {
        // Frosted glass body highlight
        if (inRoundedRect(x, y, x0 + w * 0.08, y0 + h * 0.08, w * 0.84, h * 0.84, radius * 0.68)) {
          r = Math.min(255, r + 24);
          g = Math.min(255, g + 34);
          b = Math.min(255, b + 46);
        }
        // LCD glass screen pane
        if (inRoundedRect(x, y, x0 + w * 0.17, y0 + h * 0.16, w * 0.66, h * 0.25, radius * 0.3)) {
          r = 216;
          g = 236;
          b = 242;
        }
        // 3x3 keycap matrix below LCD
        const gridX0 = x0 + w * 0.18;
        const gridY0 = y0 + h * 0.48;
        const cellW = w * 0.18;
        const gap = w * 0.05;
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < 3; col++) {
            const kx = gridX0 + col * (cellW + gap);
            const ky = gridY0 + row * (cellW + gap);
            if (inRoundedRect(x, y, kx, ky, cellW, cellW * 0.78, cellW * 0.22)) {
              if (row === 1 && col === 2) {
                // Amber equals/SHIFT accent
                r = 245;
                g = 178;
                b = 58;
              } else {
                r = 228;
                g = 238;
                b = 248;
              }
            }
          }
        }
      }
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function writeIcons() {
  ensureDir(destIconsDir);
  fs.writeFileSync(path.join(destIconsDir, 'icon-192.png'), renderCalculatorIconPng(192, false));
  fs.writeFileSync(path.join(destIconsDir, 'icon-512.png'), renderCalculatorIconPng(512, false));
  fs.writeFileSync(path.join(destIconsDir, 'icon-maskable-512.png'), renderCalculatorIconPng(512, true));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="bg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1e293b" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <linearGradient id="lcd" x1="14" y1="12" x2="50" y2="28" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#e0f2fe" />
      <stop offset="100%" stop-color="#bae6fd" />
    </linearGradient>
  </defs>
  <rect x="6" y="4" width="52" height="56" rx="12" fill="url(#bg)" stroke="#94a3b8" stroke-opacity="0.45" stroke-width="1.5"/>
  <rect x="13" y="12" width="38" height="15" rx="4" fill="url(#lcd)" />
  <text x="47" y="23" text-anchor="end" font-family="ui-monospace, monospace" font-size="9" font-weight="700" fill="#0f172a">√2/2</text>
  <rect x="13" y="33" width="10" height="8" rx="2.5" fill="#e2e8f0" fill-opacity="0.88" />
  <rect x="27" y="33" width="10" height="8" rx="2.5" fill="#e2e8f0" fill-opacity="0.88" />
  <rect x="41" y="33" width="10" height="8" rx="2.5" fill="#e2e8f0" fill-opacity="0.88" />
  <rect x="13" y="45" width="10" height="8" rx="2.5" fill="#e2e8f0" fill-opacity="0.88" />
  <rect x="27" y="45" width="10" height="8" rx="2.5" fill="#e2e8f0" fill-opacity="0.88" />
  <rect x="41" y="45" width="10" height="8" rx="2.5" fill="#f59e0b" />
</svg>
`;
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), svg, 'utf8');
  console.log('[prepare-assets] Generated PWA PNG icons and favicon.svg');
}

copyMathLiveFonts();
writeIcons();
