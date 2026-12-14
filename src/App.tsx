import React, { useEffect, useRef } from 'react';
import { GlassSkin, ThemeMode, useCalculator } from './state/useCalculator';
import { MathDisplay } from './components/MathDisplay';
import { Keypad } from './components/Keypad';
import { HistoryDrawer } from './components/HistoryDrawer';
import {
  dismissPwaUpdateToast,
  reloadWithUpdatedPwa,
  usePwaUpdateReady,
} from './lib/pwaUpdateStore';

const THEME_COLORS: Record<GlassSkin, Record<'light' | 'dark', string>> = {
  aqua: { light: '#d4e8f6', dark: '#0b1623' },
  liquid: { light: '#e4e7ec', dark: '#232a30' },
};

const SKIN_LABELS: Record<GlassSkin, string> = {
  aqua: 'Aqua',
  liquid: 'Liquid',
};

const THEME_LABELS: Record<ThemeMode, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
};

export const App: React.FC = () => {
  const calc = useCalculator();
  const updateReady = usePwaUpdateReady();
  const shellRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const bgHex = THEME_COLORS[calc.skin][calc.resolvedTheme];
    document.documentElement.dataset.theme = calc.resolvedTheme;
    document.documentElement.dataset.skin = calc.skin;
    document.documentElement.style.colorScheme = calc.resolvedTheme;
    document.documentElement.style.backgroundColor = bgHex;
    if (document.body) {
      document.body.style.backgroundColor = bgHex;
    }

    const metaColor = document.querySelector('meta[name="theme-color"]');
    if (metaColor) {
      metaColor.setAttribute('content', bgHex);
    }
  }, [calc.resolvedTheme, calc.skin]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;

    if (calc.skin !== 'liquid') {
      shell.style.removeProperty('--mx');
      shell.style.removeProperty('--my');
      shell.style.removeProperty('--liquid-rim-shift');
      return;
    }

    let rafId = 0;
    let latestX = 0;
    let latestY = 0;

    const applyLighting = () => {
      rafId = 0;
      const rect = shell.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = Math.min(1, Math.max(0, (latestX - rect.left) / rect.width));
      const ny = Math.min(1, Math.max(0, (latestY - rect.top) / rect.height));
      const rimShift = (nx - 0.35) * 18 - (ny - 0.25) * 10;
      shell.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
      shell.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
      shell.style.setProperty('--liquid-rim-shift', `${rimShift.toFixed(1)}deg`);
    };

    const handlePointerMove = (e: PointerEvent) => {
      latestX = e.clientX;
      latestY = e.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyLighting);
      }
    };

    const handlePointerLeave = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      shell.style.removeProperty('--mx');
      shell.style.removeProperty('--my');
      shell.style.removeProperty('--liquid-rim-shift');
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    window.addEventListener('blur', handlePointerLeave, { passive: true });

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
      shell.style.removeProperty('--mx');
      shell.style.removeProperty('--my');
      shell.style.removeProperty('--liquid-rim-shift');
    };
  }, [calc.skin]);

  const keepFocus = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div
      className={`app-viewport theme-${calc.resolvedTheme} skin-${calc.skin}`}
      data-theme={calc.resolvedTheme}
      data-skin={calc.skin}
    >
      <svg className="liquid-svg-defs" aria-hidden="true" focusable="false">
        <defs>
          <filter id="liquid-caustic-refract" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.016 0.022"
              numOctaves="2"
              seed="7"
              result="lensWave"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lensWave"
              scale="7"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <main ref={shellRef} className={`calc-shell ${calc.compact ? 'is-compact' : ''}`}>
        {/* Top Utility Bar */}
        <header className="calc-header">
          <div className="brand-block">
            <h1 className="brand-title">fx-570ES PLUS</h1>
            <span className="brand-sub">Natural-V.P.A.M.</span>
          </div>

          <div className="header-controls">
            <button
              type="button"
              className={`top-pill hint-toggle ${calc.showHints ? 'active' : ''}`}
              aria-pressed={calc.showHints}
              onMouseDown={keepFocus}
              onClick={calc.toggleHints}
              title="Toggle key subtitle hints (?)"
            >
              ?
            </button>
            <button
              type="button"
              className={`top-pill ${calc.historyOpen ? 'active' : ''}`}
              onMouseDown={keepFocus}
              onClick={() => calc.setHistoryOpen((o) => !o)}
              title="Calculation history"
            >
              Hist{calc.history.length > 0 ? ` (${calc.history.length})` : ''}
            </button>
            <button
              type="button"
              className={`top-pill ${calc.compact ? 'active' : ''}`}
              aria-pressed={calc.compact}
              onMouseDown={keepFocus}
              onClick={calc.toggleCompact}
              title="Toggle compact split-screen keypad"
            >
              {calc.compact ? 'Expand' : 'Mini'}
            </button>
            <button
              type="button"
              className="top-pill skin-pill"
              onMouseDown={keepFocus}
              onClick={calc.cycleSkin}
              title="Switch glass skin (Aqua / Liquid)"
              aria-label={`Skin: ${SKIN_LABELS[calc.skin]}. Click to switch`}
            >
              {SKIN_LABELS[calc.skin]}
            </button>
            <button
              type="button"
              className="top-pill theme-pill"
              onMouseDown={keepFocus}
              onClick={calc.cycleThemeMode}
              title="Cycle theme: Auto (system) → Light → Dark"
              aria-label={`Theme mode: ${THEME_LABELS[calc.themeMode]}. Click to cycle`}
            >
              {THEME_LABELS[calc.themeMode]}
            </button>
          </div>
        </header>

        {/* Frosted Natural-V.P.A.M. LCD */}
        <MathDisplay calc={calc} />

        {/* Casio Authentic Physical Keypad */}
        <Keypad
          onPress={calc.pressKey}
          showHints={calc.showHints}
          shiftActive={calc.shift}
          alphaActive={calc.alpha}
          stoActive={calc.stoPending}
          rclActive={calc.rclPending}
          compact={calc.compact}
          poweredOff={calc.poweredOff}
        />

        {/* Scrollable History Slide-over */}
        <HistoryDrawer
          open={calc.historyOpen}
          entries={calc.history}
          onClose={() => calc.setHistoryOpen(false)}
          onClear={calc.clearHistory}
          onInsert={calc.reinsertHistoryEntry}
          onCopy={(entry) =>
            void calc.handleCopyMath({
              exprLatex: entry.expressionLatex,
              exprPlain: entry.expressionPlain,
              resultLatex: entry.resultLatex,
              resultPlain: entry.resultPlain,
            })
          }
        />

        {/* Subtle PWA Background Update Reload Prompt */}
        {updateReady && (
          <div className="pwa-update-toast" role="status" aria-live="polite">
            <span>Update ready</span>
            <button type="button" className="pwa-toast-btn" onMouseDown={keepFocus} onClick={reloadWithUpdatedPwa}>
              Reload
            </button>
            <button
              type="button"
              className="pwa-toast-dismiss"
              onMouseDown={keepFocus}
              onClick={dismissPwaUpdateToast}
              aria-label="Dismiss update notification"
            >
              ✕
            </button>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
