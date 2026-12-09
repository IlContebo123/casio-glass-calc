import React, { useRef, useState } from 'react';
import {
  ALL_KEY_SPECS,
  CasioKeyId,
  CasioKeySpec,
  FLANK_LEFT_KEYS,
  FLANK_RIGHT_KEYS,
  MAIN_ROWS,
  SCI_ROW_1,
  SCI_ROW_2,
  SCI_ROW_3,
} from '../data/keypadLayout';
import { MathKeyGlyph } from './MathKeyGlyph';

interface KeypadProps {
  onPress: (id: CasioKeyId) => void;
  showHints: boolean;
  shiftActive: boolean;
  alphaActive: boolean;
  stoActive: boolean;
  rclActive: boolean;
  compact: boolean;
  poweredOff: boolean;
}

interface TooltipState {
  spec: CasioKeySpec;
}

function triggerHaptic(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
  } catch {
    // Ignore on platforms without vibration support
  }
}

export const Keypad: React.FC<KeypadProps> = ({
  onPress,
  showHints,
  shiftActive,
  alphaActive,
  stoActive,
  rclActive,
  compact,
  poweredOff,
}) => {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef<boolean>(false);

  const clearTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Keep <math-field> focus and blinking caret persistent on every button/D-pad tap
    e.preventDefault();
  };

  const handlePointerDown = (spec: CasioKeySpec) => {
    clearTimer();
    longPressedRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      setTooltip({ spec });
    }, 440);
  };

  const handlePointerUpOrCancel = () => {
    clearTimer();
  };

  const handleKeyClick = (spec: CasioKeySpec) => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    triggerHaptic();
    setTooltip(null);
    onPress(spec.id);
  };

  const handleDpadClick = (dir: 'UP' | 'LEFT' | 'RIGHT' | 'DOWN') => {
    triggerHaptic();
    onPress(dir);
  };

  const renderKey = (spec: CasioKeySpec, extraClass = '') => {
    const isModifierLit =
      (spec.id === 'SHIFT' && shiftActive) ||
      (spec.id === 'ALPHA' && alphaActive) ||
      (spec.id === 'RCL' && (stoActive || rclActive));
    const varTargetLit = (stoActive || rclActive) && Boolean(spec.varLetter);
    const wakeReady = poweredOff && spec.id === 'ON';

    return (
      <div key={spec.id} className={`key-cell ${extraClass}`}>
        <div className="key-legends" aria-hidden="true">
          {spec.shift && (
            <span className="legend-shift">
              {spec.shiftGlyph ? <MathKeyGlyph name={spec.shiftGlyph} className="legend-glyph" /> : spec.shift}
            </span>
          )}
          {spec.alpha && <span className="legend-alpha">{spec.alpha}</span>}
        </div>
        <button
          type="button"
          data-key={spec.id}
          aria-label={spec.detail}
          className={`casio-key variant-${spec.variant ?? 'default'} ${isModifierLit ? 'modifier-lit' : ''} ${varTargetLit ? 'var-target' : ''} ${wakeReady ? 'wake-ready' : ''}`}
          onMouseDown={handleMouseDown}
          onPointerDown={() => handlePointerDown(spec)}
          onPointerUp={handlePointerUpOrCancel}
          onPointerLeave={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onClick={() => handleKeyClick(spec)}
        >
          <span className="key-primary">
            {spec.primaryGlyph ? <MathKeyGlyph name={spec.primaryGlyph} className="primary-glyph" /> : spec.primary}
          </span>
          {showHints && <span className="key-hint-overlay">{spec.hint}</span>}
        </button>
      </div>
    );
  };

  return (
    <div
      className={`keypad-root ${compact ? 'is-compact' : ''} ${poweredOff ? 'is-sleeping' : ''}`}
      role="group"
      aria-label="Calculator Keypad"
    >
      {tooltip && (
        <div className="key-longpress-tooltip" role="tooltip">
          <div className="tooltip-head">
            <strong>{tooltip.spec.primary}</strong>
            <button
              type="button"
              className="tooltip-close"
              onMouseDown={handleMouseDown}
              onClick={() => setTooltip(null)}
              aria-label="Close key hint"
            >
              ✕
            </button>
          </div>
          <p>{tooltip.spec.detail}</p>
        </div>
      )}

      {/* Top Deck: SHIFT / ALPHA / REPLAY D-Pad / MODE / ON */}
      <div className="control-deck">
        <div className="deck-side-col">
          <div className="deck-pair">
            {renderKey(ALL_KEY_SPECS.SHIFT)}
            {renderKey(ALL_KEY_SPECS.ALPHA)}
          </div>
          <div className="deck-pair">
            {FLANK_LEFT_KEYS.map((k) => renderKey(k))}
          </div>
        </div>

        {/* Authentic 4-way REPLAY D-Pad */}
        <div className="replay-dpad" aria-label="REPLAY Navigation Pad">
          <button
            type="button"
            data-key="UP"
            className="dpad-btn dpad-up"
            aria-label="Cursor Up / History"
            onMouseDown={handleMouseDown}
            onClick={() => handleDpadClick('UP')}
          >
            ▲
          </button>
          <button
            type="button"
            data-key="LEFT"
            className="dpad-btn dpad-left"
            aria-label="Cursor Left"
            onMouseDown={handleMouseDown}
            onClick={() => handleDpadClick('LEFT')}
          >
            ◀
          </button>
          <div className="dpad-center" aria-hidden="true">
            REPLAY
          </div>
          <button
            type="button"
            data-key="RIGHT"
            className="dpad-btn dpad-right"
            aria-label="Cursor Right"
            onMouseDown={handleMouseDown}
            onClick={() => handleDpadClick('RIGHT')}
          >
            ▶
          </button>
          <button
            type="button"
            data-key="DOWN"
            className="dpad-btn dpad-down"
            aria-label="Cursor Down"
            onMouseDown={handleMouseDown}
            onClick={() => handleDpadClick('DOWN')}
          >
            ▼
          </button>
        </div>

        <div className="deck-side-col">
          <div className="deck-pair">
            {renderKey(ALL_KEY_SPECS.MODE)}
            {renderKey(ALL_KEY_SPECS.ON)}
          </div>
          <div className="deck-pair">
            {FLANK_RIGHT_KEYS.map((k) => renderKey(k))}
          </div>
        </div>
      </div>

      {/* Scientific 6-Column Block */}
      {!compact && (
        <div className="sci-grid" aria-label="Scientific Functions">
          {SCI_ROW_1.map((k) => renderKey(k))}
          {SCI_ROW_2.map((k) => renderKey(k))}
          {SCI_ROW_3.map((k) => renderKey(k))}
        </div>
      )}

      {/* Main 5-Column Numeric & Operator Keypad */}
      <div className="main-grid" aria-label="Numeric and Arithmetic Keys">
        {MAIN_ROWS.flat().map((k) => renderKey(k))}
      </div>
    </div>
  );
};
