import * as MathLive from 'mathlive';
import 'mathlive/static.css';

let initialized = false;

export function ensureMathLiveConfigured(): void {
  if (initialized) return;
  initialized = true;

  if (typeof window === 'undefined') return;
  const MFE = (MathLive as unknown as {
    MathfieldElement?: {
      fontsDirectory: string | null;
      soundsDirectory: string | null;
      keypressSound?: unknown;
      plonkSound?: unknown;
    };
  }).MathfieldElement;

  if (MFE) {
    const base = import.meta.env.BASE_URL || '/casio-glass-calc/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    MFE.fontsDirectory = `${normalizedBase}mathlive-fonts`;
    MFE.soundsDirectory = null;
    MFE.keypressSound = null;
    MFE.plonkSound = null;
  }

  const win = window as unknown as {
    mathVirtualKeyboardPolicy?: string;
    mathVirtualKeyboard?: { hide?: () => void };
  };
  win.mathVirtualKeyboardPolicy = 'manual';
  try {
    win.mathVirtualKeyboard?.hide?.();
  } catch {
    // ignore if virtual keyboard API is unavailable
  }
}

export function renderLatexMarkupSafe(latex: string): string {
  const normalized = latex.replace(/\\Ans(?![a-zA-Z])/g, '\\mathrm{Ans}');
  try {
    ensureMathLiveConfigured();
    if (typeof MathLive.convertLatexToMarkup === 'function') {
      return MathLive.convertLatexToMarkup(normalized, { defaultMode: 'math' });
    }
  } catch {
    // Fallback below if running in stripped test DOM
  }
  return normalized;
}
