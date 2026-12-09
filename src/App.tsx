import React, { useEffect, useState } from 'react';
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
  aqua: { light: '#c9e2f2', dark: '#0c1826' },
  frost: { light: '#dbe7f0', dark: '#0f1722' },
  obsidian: { light: '#090d14', dark: '#090d14' },
};

const SKIN_LABELS: Record<GlassSkin, string> = {
  aqua: 'Aqua',
  frost: 'Frost',
  obsidian: 'Obsidian',
};

const THEME_LABELS: Record<ThemeMode, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
};

export const App: React.FC = () => {
  const calc = useCalculator();
  const updateReady = usePwaUpdateReady();
  const [wcoActive, setWcoActive] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as Navigator & { windowControlsOverlay?: { visible: boolean } };
    return Boolean(nav.windowControlsOverlay?.visible);
  });

  useEffect(() => {
    document.documentElement.dataset.theme = calc.resolvedTheme;
    document.documentElement.dataset.skin = calc.skin;

    const metaColor = document.querySelector('meta[name="theme-color"]');
    if (metaColor) {
      metaColor.setAttribute('content', THEME_COLORS[calc.skin][calc.resolvedTheme]);
    }
  }, [calc.resolvedTheme, calc.skin]);

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      windowControlsOverlay?: {
        visible: boolean;
        addEventListener?: (type: string, cb: () => void) => void;
        removeEventListener?: (type: string, cb: () => void) => void;
      };
    };
    const wco = nav.windowControlsOverlay;
    if (!wco) return;
    const sync = () => setWcoActive(Boolean(wco.visible));
    sync();
    wco.addEventListener?.('geometrychange', sync);
    return () => wco.removeEventListener?.('geometrychange', sync);
  }, []);

  const keepFocus = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div
      className={`app-viewport theme-${calc.resolvedTheme} skin-${calc.skin} ${wcoActive ? 'is-wco' : ''} ${calc.edgeToEdge ? 'is-edge-to-edge' : ''}`}
      data-theme={calc.resolvedTheme}
      data-skin={calc.skin}
      data-wco={wcoActive ? 'true' : 'false'}
    >
      {/* Subtle luminous ambient light mesh behind translucent glass shell */}
      <div className="ambient-mesh" aria-hidden="true">
        <span className="mesh-orb orb-1" />
        <span className="mesh-orb orb-2" />
        <span className="mesh-orb orb-3" />
      </div>

      <main className={`calc-shell ${calc.compact ? 'is-compact' : ''} ${calc.edgeToEdge || wcoActive ? 'is-full-bleed' : ''}`}>
        {/* Top Liquid Glass Utility Bar (also Window Controls Overlay title bar when installed) */}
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
              title="Switch Liquid Glass skin (Aqua Glass / Clean Frost / Obsidian)"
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
