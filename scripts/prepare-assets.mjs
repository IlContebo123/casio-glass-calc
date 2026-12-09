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

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mix(a, b, t) {
  return a + (b - a) * clamp01(t);
}

function mixColor(c1, c2, t) {
  const u = clamp01(t);
  return [mix(c1[0], c2[0], u), mix(c1[1], c2[1], u), mix(c1[2], c2[2], u)];
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Signed distance to a rounded rectangle (negative inside, positive outside)
function sdRoundedRect(px, py, rx, ry, rw, rh, r) {
  const rad = Math.min(r, rw * 0.5, rh * 0.5);
  const cx = rx + rw * 0.5;
  const cy = ry + rh * 0.5;
  const hx = rw * 0.5 - rad;
  const hy = rh * 0.5 - rad;
  const qx = Math.abs(px - cx) - hx;
  const qy = Math.abs(py - cy) - hy;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
}

function blendPixel(buf, idx, sr, sg, sb, sa) {
  if (sa <= 0) return;
  const da = buf[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) {
    buf[idx] = 0;
    buf[idx + 1] = 0;
    buf[idx + 2] = 0;
    buf[idx + 3] = 0;
    return;
  }
  const dr = buf[idx];
  const dg = buf[idx + 1];
  const db = buf[idx + 2];
  buf[idx] = Math.round(clamp01((sr * sa + dr * da * (1 - sa)) / (outA * 255)) * 255);
  buf[idx + 1] = Math.round(clamp01((sg * sa + dg * da * (1 - sa)) / (outA * 255)) * 255);
  buf[idx + 2] = Math.round(clamp01((sb * sa + db * da * (1 - sa)) / (outA * 255)) * 255);
  buf[idx + 3] = Math.round(clamp01(outA) * 255);
}

function blendOverOpaque(dst, r, g, b, alpha) {
  const a = clamp01(alpha);
  dst[0] = mix(dst[0], r, a);
  dst[1] = mix(dst[1], g, a);
  dst[2] = mix(dst[2], b, a);
}

function renderCalculatorIconPng(size, maskable = false) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const aaWidth = 1.15;

  // Content box fits inside safe zone when maskable
  const cPad = maskable ? size * 0.165 : size * 0.055;
  const cx0 = cPad;
  const cy0 = cPad;
  const cw = size - cPad * 2;
  const ch = size - cPad * 2;
  const outerR = size * (maskable ? 0.16 : 0.215);

  // LCD screen geometry inside content area
  const lx = cx0 + cw * 0.13;
  const ly = cy0 + ch * 0.125;
  const lw = cw * 0.74;
  const lh = ch * 0.24;
  const lr = cw * 0.085;

  // 3x3 keycap matrix geometry
  const gx = cx0 + cw * 0.13;
  const gy = cy0 + ch * 0.43;
  const gw = cw * 0.74;
  const gh = ch * 0.44;
  const gap = cw * 0.048;
  const cellW = (gw - gap * 2) / 3;
  const cellH = (gh - gap * 2) / 3;
  const keyR = cellW * 0.34;
  const eqH = cellH * 2 + gap;

  // Define buttons: [row, col, w, h, topCol, midCol, botCol, isEquals]
  const buttons = [
    // Row 0: SHIFT (amber), ALPHA (coral-rose), Ice key
    { x: gx, y: gy, w: cellW, h: cellH, top: [253, 230, 138], mid: [245, 158, 11], bot: [217, 119, 6], rim: [255, 247, 210] },
    { x: gx + cellW + gap, y: gy, w: cellW, h: cellH, top: [254, 205, 211], mid: [244, 63, 94], bot: [210, 22, 65], rim: [255, 235, 240] },
    { x: gx + (cellW + gap) * 2, y: gy, w: cellW, h: cellH, top: [255, 255, 255], mid: [224, 242, 254], bot: [186, 230, 253], rim: [255, 255, 255] },
    // Row 1 cols 0, 1
    { x: gx, y: gy + cellH + gap, w: cellW, h: cellH, top: [255, 255, 255], mid: [226, 243, 254], bot: [188, 231, 253], rim: [255, 255, 255] },
    { x: gx + cellW + gap, y: gy + cellH + gap, w: cellW, h: cellH, top: [255, 255, 255], mid: [226, 243, 254], bot: [188, 231, 253], rim: [255, 255, 255] },
    // Row 2 cols 0, 1
    { x: gx, y: gy + (cellH + gap) * 2, w: cellW, h: cellH, top: [255, 255, 255], mid: [226, 243, 254], bot: [188, 231, 253], rim: [255, 255, 255] },
    { x: gx + cellW + gap, y: gy + (cellH + gap) * 2, w: cellW, h: cellH, top: [255, 255, 255], mid: [226, 243, 254], bot: [188, 231, 253], rim: [255, 255, 255] },
    // Tall 2-row Jewel Aqua-Cyan '=' key (col 2, rows 1-2)
    {
      x: gx + (cellW + gap) * 2,
      y: gy + cellH + gap,
      w: cellW,
      h: eqH,
      top: [103, 232, 249],
      mid: [14, 165, 210],
      bot: [2, 120, 178],
      rim: [224, 252, 255],
      isEquals: true,
    },
  ];

  // Crisp white '=' bar geometry inside tall '=' button
  const eqBarW = cellW * 0.56;
  const eqBarH = Math.max(1.5, cellW * 0.145);
  const eqBarR = eqBarH * 0.48;
  const eqCenterX = gx + (cellW + gap) * 2 + cellW * 0.5;
  const eqCenterY = gy + cellH + gap + eqH * 0.5;
  const eqBarSep = Math.max(eqBarH * 0.9, cellW * 0.17);

  const rimThickness = Math.max(1.4, size * 0.022);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    const py = y + 0.5;

    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const px = x + 0.5;

      // Normalized vertical & radial coordinates for casing gradient
      const vn = clamp01((py - cy0) / ch);
      const hn = clamp01((px - cx0) / cw);

      // Deep glossy sapphire-navy Aero casing color
      const bodyTop = [22, 62, 102];
      const bodyMid = [10, 29, 51];
      const bodyBot = [15, 48, 79];
      const rgb = vn < 0.52 ? mixColor(bodyTop, bodyMid, vn / 0.52) : mixColor(bodyMid, bodyBot, (vn - 0.52) / 0.48);

      // Ambient internal cyan caustics in upper center & bottom right
      const glowTop = Math.exp(-Math.pow((hn - 0.38) / 0.55, 2) - Math.pow((vn - 0.18) / 0.35, 2));
      blendOverOpaque(rgb, 56, 189, 248, glowTop * 0.28);
      const glowBot = Math.exp(-Math.pow((hn - 0.72) / 0.45, 2) - Math.pow((vn - 0.88) / 0.35, 2));
      blendOverOpaque(rgb, 20, 184, 166, glowBot * 0.22);

      // Subtle diagonal curved Frutiger Aero casing glass reflection
      const arcCurve = 0.46 - 0.14 * Math.sin(hn * Math.PI * 0.95);
      if (vn < arcCurve) {
        const arcStrength = (1 - smoothstep(0, arcCurve, vn)) * (0.24 * (1 - vn * 0.9));
        blendOverOpaque(rgb, 255, 255, 255, arcStrength);
      }

      let outerAlpha = 1;
      if (!maskable) {
        const dShell = sdRoundedRect(px, py, cx0, cy0, cw, ch, outerR);
        outerAlpha = clamp01(0.5 - dShell / aaWidth);
        if (outerAlpha <= 0) {
          raw[idx] = 0;
          raw[idx + 1] = 0;
          raw[idx + 2] = 0;
          raw[idx + 3] = 0;
          continue;
        }
        // Luminous specular outer edge bevel around casing
        const innerDist = -dShell;
        if (innerDist < rimThickness + aaWidth) {
          const rimFactor = smoothstep(rimThickness + aaWidth, rimThickness * 0.5, innerDist);
          const rimCol = mixColor([186, 236, 255], [56, 189, 248], vn);
          blendOverOpaque(rgb, rimCol[0], rimCol[1], rimCol[2], rimFactor * 0.78);
        }
      }

      // Soft bezel / recess shadow under LCD
      const dLcdShadow = sdRoundedRect(px, py - size * 0.008, lx - cw * 0.015, ly - ch * 0.015, lw + cw * 0.03, lh + ch * 0.03, lr * 1.15);
      const lcdShadowCov = clamp01(0.5 - dLcdShadow / (aaWidth * 2.2));
      if (lcdShadowCov > 0) {
        blendOverOpaque(rgb, 4, 12, 22, lcdShadowCov * 0.55);
      }

      // Luminous Glossy Aqua LCD screen
      const dLcd = sdRoundedRect(px, py, lx, ly, lw, lh, lr);
      const lcdCov = clamp01(0.5 - dLcd / aaWidth);
      if (lcdCov > 0) {
        const lvn = clamp01((py - ly) / lh);
        const lhn = clamp01((px - lx) / lw);
        const lcdTop = [207, 250, 254];
        const lcdMid = [56, 206, 244];
        const lcdBot = [8, 145, 186];
        const lCol = lvn < 0.45 ? mixColor(lcdTop, lcdMid, lvn / 0.45) : mixColor(lcdMid, lcdBot, (lvn - 0.45) / 0.55);
        // Subtle radial aqua glow
        const lcdGlow = Math.exp(-Math.pow((lhn - 0.5) / 0.55, 2) - Math.pow((lvn - 0.35) / 0.6, 2));
        blendOverOpaque(lCol, 240, 253, 255, lcdGlow * 0.25);
        // Smooth Aero curved glass sheen across upper half of LCD
        const lcdArc = 0.52 - 0.1 * Math.sin(lhn * Math.PI);
        if (lvn < lcdArc) {
          blendOverOpaque(lCol, 255, 255, 255, mix(0.52, 0.14, lvn / lcdArc));
        }
        // Bright 1px top inner highlight & crisp bright edge
        const lcdInnerD = -dLcd;
        if (lcdInnerD < Math.max(1.2, size * 0.014)) {
          blendOverOpaque(lCol, 245, 254, 255, 0.72);
        }
        blendOverOpaque(rgb, lCol[0], lCol[1], lCol[2], lcdCov);
      }

      // Sculpted Optical-Glass Keycaps + Drop Shadows
      for (const b of buttons) {
        // Key drop shadow
        const dShadow = sdRoundedRect(px, py - size * 0.014, b.x - size * 0.004, b.y, b.w + size * 0.008, b.h + size * 0.008, keyR);
        const shCov = clamp01(0.5 - dShadow / (aaWidth * 1.8));
        if (shCov > 0) {
          blendOverOpaque(rgb, 2, 8, 16, shCov * 0.48);
        }

        const dKey = sdRoundedRect(px, py, b.x, b.y, b.w, b.h, keyR);
        const kCov = clamp01(0.5 - dKey / aaWidth);
        if (kCov > 0) {
          const kvn = clamp01((py - b.y) / b.h);
          const khn = clamp01((px - b.x) / b.w);
          const kCol =
            kvn < 0.5 ? mixColor(b.top, b.mid, kvn / 0.5) : mixColor(b.mid, b.bot, (kvn - 0.5) / 0.5);

          // Upper optical dome gloss fading smoothly down
          const domeLimit = 0.54 - 0.08 * Math.sin(khn * Math.PI);
          if (kvn < domeLimit) {
            blendOverOpaque(kCol, 255, 255, 255, mix(0.58, 0.04, kvn / domeLimit));
          }

          // Top luminous rim highlight
          const kInner = -dKey;
          if (kInner < Math.max(1.1, size * 0.013) && kvn < 0.65) {
            blendOverOpaque(kCol, b.rim[0], b.rim[1], b.rim[2], 0.78 * (1 - kvn * 0.7));
          }

          // Crisp '=' symbol inside tall jewel button
          if (b.isEquals) {
            const dBar1 = sdRoundedRect(
              px,
              py,
              eqCenterX - eqBarW * 0.5,
              eqCenterY - eqBarSep * 0.5 - eqBarH * 0.5,
              eqBarW,
              eqBarH,
              eqBarR,
            );
            const dBar2 = sdRoundedRect(
              px,
              py,
              eqCenterX - eqBarW * 0.5,
              eqCenterY + eqBarSep * 0.5 - eqBarH * 0.5,
              eqBarW,
              eqBarH,
              eqBarR,
            );
            const barCov = Math.max(clamp01(0.5 - dBar1 / aaWidth), clamp01(0.5 - dBar2 / aaWidth));
            if (barCov > 0) {
              blendOverOpaque(kCol, 255, 255, 255, barCov * 0.96);
            }
          }

          blendOverOpaque(rgb, kCol[0], kCol[1], kCol[2], kCov);
        }
      }

      raw[idx] = 0;
      raw[idx + 1] = 0;
      raw[idx + 2] = 0;
      raw[idx + 3] = 0;
      blendPixel(raw, idx, rgb[0], rgb[1], rgb[2], outerAlpha);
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
  fs.writeFileSync(path.join(destIconsDir, 'icon-64.png'), renderCalculatorIconPng(64, false));
  fs.writeFileSync(path.join(destIconsDir, 'icon-192.png'), renderCalculatorIconPng(192, false));
  fs.writeFileSync(path.join(destIconsDir, 'icon-512.png'), renderCalculatorIconPng(512, false));
  fs.writeFileSync(path.join(destIconsDir, 'icon-maskable-512.png'), renderCalculatorIconPng(512, true));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="shellGrad" x1="32" y1="3.5" x2="32" y2="60.5" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#163e66" />
      <stop offset="52%" stop-color="#0a1d33" />
      <stop offset="100%" stop-color="#0f304f" />
    </linearGradient>
    <linearGradient id="rimGrad" x1="32" y1="3.5" x2="32" y2="60.5" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#bae6fd" stop-opacity="0.92" />
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.72" />
    </linearGradient>
    <linearGradient id="lcdGrad" x1="32" y1="10.5" x2="32" y2="24.5" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#e0f9ff" />
      <stop offset="46%" stop-color="#38cef4" />
      <stop offset="100%" stop-color="#0891ba" />
    </linearGradient>
    <linearGradient id="amberGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fde68a" />
      <stop offset="50%" stop-color="#f59e0b" />
      <stop offset="100%" stop-color="#d97706" />
    </linearGradient>
    <linearGradient id="coralGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fecdd3" />
      <stop offset="50%" stop-color="#f43f5e" />
      <stop offset="100%" stop-color="#d21641" />
    </linearGradient>
    <linearGradient id="iceGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="52%" stop-color="#e2f3fe" />
      <stop offset="100%" stop-color="#bce7fd" />
    </linearGradient>
    <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#67e8f9" />
      <stop offset="50%" stop-color="#0ea5d2" />
      <stop offset="100%" stop-color="#0278b2" />
    </linearGradient>
    <linearGradient id="domeGloss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.62" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
    </linearGradient>
    <clipPath id="shellClip">
      <rect x="3.5" y="3.5" width="57" height="57" rx="13.8" />
    </clipPath>
  </defs>

  <g clip-path="url(#shellClip)">
    <rect x="3.5" y="3.5" width="57" height="57" rx="13.8" fill="url(#shellGrad)" />
    <path d="M3.5 3.5 H60.5 V26 C46 21 20 22 3.5 29 Z" fill="#ffffff" fill-opacity="0.11" />
  </g>
  <rect x="4.25" y="4.25" width="55.5" height="55.5" rx="13" stroke="url(#rimGrad)" stroke-width="1.5" />

  <!-- Aqua Glossy LCD -->
  <rect x="10.2" y="10.5" width="43.6" height="14.2" rx="4.6" fill="#040c16" fill-opacity="0.55" transform="translate(0, 0.8)" />
  <rect x="10.8" y="10.6" width="42.4" height="13.8" rx="4.2" fill="url(#lcdGrad)" stroke="#e0f9ff" stroke-opacity="0.82" stroke-width="0.9" />
  <rect x="12" y="11.4" width="40" height="6.4" rx="3.2" fill="url(#domeGloss)" />

  <!-- 3x3 Glossy Keycap Grid -->
  <g transform="translate(10.8, 28)">
    <!-- Row 1: SHIFT Amber, ALPHA Coral, Ice Glass -->
    <rect x="0" y="0" width="12.3" height="6.8" rx="3.4" fill="url(#amberGrad)" />
    <rect x="1.2" y="0.6" width="9.9" height="3" rx="1.5" fill="url(#domeGloss)" />

    <rect x="15" y="0" width="12.3" height="6.8" rx="3.4" fill="url(#coralGrad)" />
    <rect x="16.2" y="0.6" width="9.9" height="3" rx="1.5" fill="url(#domeGloss)" />

    <rect x="30" y="0" width="12.3" height="6.8" rx="3.4" fill="url(#iceGrad)" />
    <rect x="31.2" y="0.6" width="9.9" height="3" rx="1.5" fill="url(#domeGloss)" />

    <!-- Row 2 -->
    <rect x="0" y="9.5" width="12.3" height="6.8" rx="3.4" fill="url(#iceGrad)" />
    <rect x="1.2" y="10.1" width="9.9" height="3" rx="1.5" fill="url(#domeGloss)" />

    <rect x="15" y="9.5" width="12.3" height="6.8" rx="3.4" fill="url(#iceGrad)" />
    <rect x="16.2" y="10.1" width="9.9" height="3" rx="1.5" fill="url(#domeGloss)" />

    <!-- Row 3 -->
    <rect x="0" y="19" width="12.3" height="6.8" rx="3.4" fill="url(#iceGrad)" />
    <rect x="1.2" y="19.6" width="9.9" height="3" rx="1.5" fill="url(#domeGloss)" />

    <rect x="15" y="19" width="12.3" height="6.8" rx="3.4" fill="url(#iceGrad)" />
    <rect x="16.2" y="19.6" width="9.9" height="3" rx="1.5" fill="url(#domeGloss)" />

    <!-- Tall 2-Row Jewel Aqua '=' Key -->
    <rect x="30" y="9.5" width="12.3" height="16.3" rx="4.2" fill="url(#eqGrad)" stroke="#e0fcff" stroke-opacity="0.7" stroke-width="0.8" />
    <rect x="31.2" y="10.2" width="9.9" height="5.5" rx="2.7" fill="url(#domeGloss)" />
    <rect x="32.7" y="15.3" width="6.9" height="1.9" rx="0.95" fill="#ffffff" />
    <rect x="32.7" y="18.6" width="6.9" height="1.9" rx="0.95" fill="#ffffff" />
  </g>
</svg>
`;
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), svg, 'utf8');
  console.log('[prepare-assets] Generated Frutiger Aero Aqua PWA PNG icons and favicon.svg');
}

copyMathLiveFonts();
writeIcons();
