import React, { useEffect } from 'react';
import { useCalculator } from './state/useCalculator';
import { MathDisplay } from './components/MathDisplay';
import { Keypad } from './components/Keypad';
import { HistoryDrawer } from './components/HistoryDrawer';

export const App: React.FC = () => {
  const calc = useCalculator();

  useEffect(() => {
    document.documentElement.dataset.theme = calc.theme;
  }, [calc.theme]);

  return (
    <div className={`app-viewport theme-${calc.theme}`} data-theme={calc.theme}>
      <main className={`calc-shell ${calc.compact ? 'is-compact' : ''}`}>
        {/* Top Liquid Glass Utility Bar */}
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
              onClick={calc.toggleHints}
              title="Toggle key subtitle hints (?)"
            >
              ?
            </button>
            <button
              type="button"
              className={`top-pill ${calc.historyOpen ? 'active' : ''}`}
              onClick={() => calc.setHistoryOpen((o) => !o)}
              title="Calculation history"
            >
              Hist{calc.history.length > 0 ? ` (${calc.history.length})` : ''}
            </button>
            <button
              type="button"
              className={`top-pill ${calc.compact ? 'active' : ''}`}
              aria-pressed={calc.compact}
              onClick={calc.toggleCompact}
              title="Toggle compact split-screen keypad"
            >
              {calc.compact ? 'Expand' : 'Mini'}
            </button>
            <button
              type="button"
              className="top-pill"
              onClick={calc.toggleTheme}
              title="Switch Daylight / Obsidian Glass theme"
              aria-label={`Switch to ${calc.theme === 'light' ? 'dark' : 'light'} theme`}
            >
              {calc.theme === 'light' ? 'Dark' : 'Light'}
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
      </main>
    </div>
  );
};

export default App;
