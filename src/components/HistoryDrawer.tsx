import React from 'react';
import { renderLatexMarkupSafe } from '../lib/mathliveSetup';
import type { HistoryEntry } from '../math/types';

interface HistoryDrawerProps {
  open: boolean;
  entries: HistoryEntry[];
  onClose: () => void;
  onClear: () => void;
  onInsert: (entry: HistoryEntry, target: 'expression' | 'result') => void;
  onCopy: (entry: HistoryEntry) => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  open,
  entries,
  onClose,
  onClear,
  onInsert,
  onCopy,
}) => {
  if (!open) return null;

  return (
    <aside className="history-drawer" role="dialog" aria-label="Calculation History">
      <div className="history-header">
        <div>
          <h3>Calculation History</h3>
          <span className="history-sub">Tap expression or result to re-insert</span>
        </div>
        <div className="history-header-actions">
          {entries.length > 0 && (
            <button type="button" className="top-pill danger" onClick={onClear}>
              Clear
            </button>
          )}
          <button type="button" className="top-pill" onClick={onClose} aria-label="Close history">
            Done
          </button>
        </div>
      </div>

      <div className="history-list">
        {entries.length === 0 ? (
          <div className="history-empty">No calculations recorded yet. Press = to evaluate an expression.</div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="history-card">
              <div className="history-meta">
                <span className="history-mode-tag">{entry.mode}</span>
                <button
                  type="button"
                  className="history-copy-btn"
                  onClick={() => onCopy(entry)}
                  title="Copy as OneNote MathML"
                >
                  Copy MathML
                </button>
              </div>
              <button
                type="button"
                className="history-row-btn expr"
                onClick={() => onInsert(entry, 'expression')}
                title="Re-insert expression"
                dangerouslySetInnerHTML={{ __html: renderLatexMarkupSafe(entry.expressionLatex) }}
              />
              <button
                type="button"
                className="history-row-btn res"
                onClick={() => onInsert(entry, 'result')}
                title="Re-insert result"
              >
                <span className="history-eq">=</span>
                <span dangerouslySetInnerHTML={{ __html: renderLatexMarkupSafe(entry.resultLatex) }} />
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
