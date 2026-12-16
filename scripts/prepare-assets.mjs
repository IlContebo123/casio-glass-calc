import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const srcFontsDir = path.join(rootDir, 'node_modules', 'mathlive', 'fonts');
const destFontsDir = path.join(rootDir, 'public', 'mathlive-fonts');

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

// PWA icons / favicon are now static, hand-designed assets (public/icons/icon-v4-*.png, public/favicon-v4.svg).

copyMathLiveFonts();
