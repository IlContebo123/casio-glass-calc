import React, { useEffect } from 'react';
import { GlassSkin, ThemeMode, useCalculator } from './state/useCalculator';
import { MathDisplay } from './components/MathDisplay';
import { Keypad } from './components/Keypad';
import { HistoryDrawer } from './components/HistoryDrawer';
import {
  dismissPwaUpdateToast,
  reloadWithUpdatedPwa,
  usePwaUpdateReady,
} from './lib/pwaUpdateStore';

export const THEME_COLORS: Record<GlassSkin, Record<'light' | 'dark', string>> = {
  liquid: { light: '#e4e7ec', dark: '#232a30' },
  solid: { light: '#eaeef3', dark: '#14181e' },
  classic: { light: '#d6d8d5', dark: '#1b1d1c' },
};

const SKIN_LABELS: Record<GlassSkin, string> = {
  liquid: 'Liquid',
  solid: 'Solid',
  classic: 'Classic',
};

const THEME_LABELS: Record<ThemeMode, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
};

export const App: React.FC = () => {
  const calc = useCalculator();
  const updateReady = usePwaUpdateReady();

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

      <main className={`calc-shell ${calc.compact ? 'is-compact' : ''}`}>
        {/* Top Utility Bar */}
        <header className="calc-header">
          <div className="brand-block">
            <h1 className="brand-title">fx-570ES PLUS</h1>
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
              title="Switch skin (Liquid / Solid / Classic)"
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
