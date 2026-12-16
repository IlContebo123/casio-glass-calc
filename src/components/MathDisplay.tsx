import React, { useEffect, useRef } from 'react';
import type { MathfieldElement } from 'mathlive';
import { ensureMathLiveConfigured, renderLatexMarkupSafe } from '../lib/mathliveSetup';
import type { useCalculator } from '../state/useCalculator';
import type { EqnType, SetupState, StatType, StoredValue, VarName } from '../math/types';
import { formatDecimalOutput } from '../math/evaluator';

ensureMathLiveConfigured();

type CalcStore = ReturnType<typeof useCalculator>;

interface MathDisplayProps {
  calc: CalcStore;
}

const MEMORY_DISPLAY_ORDER: ReadonlyArray<VarName | 'Ans'> = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'X',
  'Y',
  'M',
  'Ans',
];

function formatMemoryCellValue(stored: StoredValue, setup: SetupState): string {
  if (setup.ioMode === 'MthIO' && stored.exact?.kind === 'surd') {
    const exactStr = stored.exact.value.toPlainString(setup.fractionFormat === 'ab/c');
    if (exactStr.length <= 14) {
      return exactStr;
    }
  }
  return formatDecimalOutput(stored.decimal, setup.numberFormat).plain;
}

const STAT_TYPE_ITEMS: Array<{ type: StatType; label: string; formula: string }> = [
  { type: 1, label: '1: 1-VAR', formula: 'Single variable' },
  { type: 2, label: '2: A+BX', formula: 'Linear' },
  { type: 3, label: '3: _+CX²', formula: 'Quadratic' },
  { type: 4, label: '4: ln X', formula: 'Logarithmic' },
  { type: 5, label: '5: e^X', formula: 'Exp (e^BX)' },
  { type: 6, label: '6: A·B^X', formula: 'Power base B' },
  { type: 7, label: '7: A·X^B', formula: 'Power X^B' },
  { type: 8, label: '8: 1/X', formula: 'Inverse' },
];

const EQN_TYPE_ITEMS: Array<{ type: EqnType; label: string; desc: string }> = [
  { type: 1, label: '1: anX + bnY = cn', desc: '2×2 Linear' },
  { type: 2, label: '2: anX + bnY + cnZ = dn', desc: '3×3 Linear' },
  { type: 3, label: '3: aX² + bX + c = 0', desc: 'Quadratic' },
  { type: 4, label: '4: aX³ + bX² + cX + d = 0', desc: 'Cubic' },
];

function StaticMath({ latex, className }: { latex: string; className?: string }) {
  const html = renderLatexMarkupSafe(latex || '0');
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

function isCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    if (window.matchMedia('(pointer: coarse)').matches) return true;
    return window.matchMedia('(any-pointer: coarse)').matches && !window.matchMedia('(pointer: fine)').matches;
  } catch {
    return false;
  }
}

function enforceNoSoftKeyboard(mf: MathfieldElement): void {
  try {
    if ('mathVirtualKeyboardPolicy' in mf) {
      mf.mathVirtualKeyboardPolicy = 'manual';
    }
    mf.setAttribute('math-virtual-keyboard-policy', 'manual');
    mf.setAttribute('virtualkeyboardpolicy', 'manual');
    mf.setAttribute('inputmode', 'none');
    const sinks = mf.shadowRoot?.querySelectorAll?.(
      '[contenteditable], textarea, input, [part="keyboard-sink"]',
    );
    sinks?.forEach((node) => {
      node.setAttribute('inputmode', 'none');
      node.setAttribute('virtualkeyboardpolicy', 'manual');
    });
  } catch {
    // ignore in stripped DOM
  }
}

function blurMathFieldSink(mf: MathfieldElement): void {
  try {
    const shadowActive = mf.shadowRoot?.activeElement as HTMLElement | null;
    shadowActive?.blur?.();
    (mf as unknown as HTMLElement).blur?.();
  } catch {
    // ignore
  }
}

export const MathDisplay: React.FC<MathDisplayProps> = ({ calc }) => {
  const mfRef = useRef<MathfieldElement | null>(null);
  const resumeSuppressFocusUntilRef = useRef<number>(0);
  const {
    mode,
    setup,
    memory,
    exprLatex,
    setExprLatex,
    onUserFieldEdit,
    evalResult,
    displayMode,
    justEvaluated,
    clearStaleResult,
    poweredOff,
    wakeUp,
    shift,
    alpha,
    hyp,
    stoPending,
    rclPending,
    memoryOverlayOpen,
    toggleMemoryOverlay,
    closeMemoryOverlay,
    handleStoreVariable,
    handleRecallVariable,
    overlay,
    setOverlay,
    errorState,
    setErrorState,
    statusNotice,
    promptFlow,
    setPromptFlow,
    statState,
    setStatState,
    eqnState,
    setEqnState,
    tableState,
    setTableState,
    copyMode,
    toggleCopyMode,
    copyFeedback,
    editorRef,
    pressKey,
    handleCopyMath,
    getActiveResultDisplay,
    selectCalcMode,
    selectStatType,
    selectEqnType,
    runEqnSolve,
    runTableGenerate,
    performClear,
    handleOverlayDigit,
    commitPromptStep,
  } = calc;

  const showMemoryOverlay = !poweredOff && !errorState && (stoPending || rclPending || memoryOverlayOpen);

  const isMathEditorVisible =
    !poweredOff &&
    !errorState &&
    !overlay &&
    !promptFlow &&
    (mode === 'COMP' ||
      (mode === 'STAT' && statState.screen === 'calc') ||
      (mode === 'TABLE' && tableState.screen === 'expr'));

  const keepFocus = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  // Mount MathfieldElement configuration & bridge
  useEffect(() => {
    const mf = mfRef.current;
    if (!mf) return;
    ensureMathLiveConfigured();

    // Guarded configuration for real MathLive WebComponent (safe if jsdom)
    enforceNoSoftKeyboard(mf);
    try {
      if ('menuItems' in mf) {
        mf.menuItems = [];
      }
      if ('smartFence' in mf) {
        mf.smartFence = false;
      }
      if ('defaultMode' in mf) {
        mf.defaultMode = 'math';
      }
      if ('smartMode' in mf) {
        mf.smartMode = false;
      }
      if ('macros' in mf) {
        mf.macros = {
          ...mf.macros,
          Ans: { def: '\\mathrm{Ans}', args: 0, captureSelection: true, expand: false },
        };
      }
    } catch {
      // ignore in stripped jsdom
    }

    const focusMathField = () => {
      enforceNoSoftKeyboard(mf);
      if (document.visibilityState === 'hidden') return;
      if (isCoarsePointerDevice() && Date.now() < resumeSuppressFocusUntilRef.current) {
        return;
      }
      try {
        (mf as unknown as HTMLElement).focus?.({ preventScroll: true });
      } catch {
        mf.focus?.();
      }
    };

    const handleFocusIn = () => {
      enforceNoSoftKeyboard(mf);
      if (
        isCoarsePointerDevice() &&
        (document.visibilityState === 'hidden' || Date.now() < resumeSuppressFocusUntilRef.current)
      ) {
        blurMathFieldSink(mf);
      }
    };

    const forceMathMode = () => {
      try {
        if ('mode' in mf && mf.mode !== 'math') {
          mf.mode = 'math';
        }
        mf.executeCommand?.(['switchMode', 'math']);
      } catch {
        // ignore in stripped jsdom
      }
    };

    const handleInput = () => {
      const val = typeof mf.getValue === 'function' ? mf.getValue() : mf.textContent ?? '';
      onUserFieldEdit(val);
    };

    const handleKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || (e.key === '=' && !alpha && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault();
        e.stopPropagation();
        pressKey('EQ');
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        pressKey('AC');
        return;
      }
      if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        e.preventDefault();
        e.stopPropagation();
        pressKey(e.key === 'ArrowLeft' ? 'LEFT' : 'RIGHT');
        return;
      }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && (justEvaluated || exprLatex.trim() === '')) {
        e.preventDefault();
        e.stopPropagation();
        pressKey(e.key === 'ArrowUp' ? 'UP' : 'DOWN');
        return;
      }
      if (!justEvaluated) return;

      if (e.key === 'Backspace') {
        clearStaleResult();
        return;
      }

      const binMap: Record<string, Parameters<typeof pressKey>[0]> = {
        '+': 'ADD',
        '-': 'SUB',
        '*': 'MUL',
        '/': 'DIV',
      };
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (binMap[e.key]) {
          e.preventDefault();
          e.stopPropagation();
          pressKey(binMap[e.key]);
          return;
        }
        if (e.key === '^') {
          e.preventDefault();
          e.stopPropagation();
          pressKey('POW');
          return;
        }
        if (e.key === '!' || e.key === '%') {
          e.preventDefault();
          e.stopPropagation();
          clearStaleResult();
          if (typeof mf.setValue === 'function' && typeof mf.insert === 'function') {
            mf.setValue('\\Ans', { mode: 'math', silenceNotifications: true });
            forceMathMode();
            mf.executeCommand?.('moveToMathfieldEnd');
            mf.insert(e.key === '!' ? '!' : '\\%', { mode: 'math', focus: true });
            setExprLatex(typeof mf.getValue === 'function' ? mf.getValue() : '');
          }
          return;
        }
        if (e.key.length === 1 && /^[0-9a-zA-Z.()]$/.test(e.key)) {
          clearStaleResult();
          if (typeof mf.setValue === 'function') {
            mf.setValue('', { mode: 'math', silenceNotifications: true });
          }
          forceMathMode();
          setExprLatex('');
        }
      }
    };

    mf.addEventListener('input', handleInput);
    mf.addEventListener('keydown', handleKeyDownCapture, true);
    mf.addEventListener('focusin', handleFocusIn);

    editorRef.current = {
      insert: (latex: string, opts) => {
        if (opts?.focus !== false) focusMathField();
        try {
          if ('mode' in mf && mf.mode !== 'math') {
            mf.mode = 'math';
          }
        } catch {
          // ignore
        }
        if (typeof mf.insert === 'function') {
          mf.insert(latex, {
            mode: 'math',
            insertionMode: 'replaceSelection',
            selectionMode: 'placeholder',
            focus: opts?.focus ?? true,
          });
          const updated = typeof mf.getValue === 'function' ? mf.getValue() : '';
          setExprLatex(updated);
        } else {
          setExprLatex((prev) => `${prev}${latex}`);
        }
      },
      deleteBackward: () => {
        focusMathField();
        if (typeof mf.executeCommand === 'function') {
          mf.executeCommand('deleteBackward');
          setExprLatex(typeof mf.getValue === 'function' ? mf.getValue() : '');
        } else {
          setExprLatex((prev) => prev.slice(0, -1));
        }
      },
      moveCursor: (dir) => {
        focusMathField();
        if (typeof mf.executeCommand === 'function') {
          const hasOffsets = typeof mf.position === 'number' && typeof mf.lastOffset === 'number';
          const collapsed = 'selectionIsCollapsed' in mf ? mf.selectionIsCollapsed !== false : true;

          if ((dir === 'left' || dir === 'right') && hasOffsets && collapsed && mf.lastOffset > 0) {
            if (dir === 'left' && mf.position <= 0) {
              mf.executeCommand('moveToMathfieldEnd');
              return;
            }
            if (dir === 'right' && mf.position >= mf.lastOffset) {
              mf.executeCommand('moveToMathfieldStart');
              return;
            }
          }

          const cmdMap = {
            left: 'moveToPreviousChar',
            right: 'moveToNextChar',
            up: 'moveUp',
            down: 'moveDown',
          } as const;
          const prevPos = hasOffsets ? mf.position : null;
          mf.executeCommand(cmdMap[dir]);

          if (
            (dir === 'left' || dir === 'right') &&
            prevPos !== null &&
            collapsed &&
            mf.lastOffset > 0 &&
            mf.position === prevPos
          ) {
            if (dir === 'left' && mf.position <= 0) {
              mf.executeCommand('moveToMathfieldEnd');
            } else if (dir === 'right' && mf.position >= mf.lastOffset) {
              mf.executeCommand('moveToMathfieldStart');
            }
          }
        }
      },
      moveToStart: () => {
        focusMathField();
        if (typeof mf.executeCommand === 'function') {
          mf.executeCommand('moveToMathfieldStart');
        }
      },
      moveToEnd: () => {
        focusMathField();
        if (typeof mf.executeCommand === 'function') {
          mf.executeCommand('moveToMathfieldEnd');
        }
      },
      setValue: (latex: string) => {
        setExprLatex(latex);
        if (typeof mf.setValue === 'function') {
          mf.setValue(latex, { mode: 'math', silenceNotifications: true });
        } else {
          mf.textContent = latex;
        }
        forceMathMode();
      },
      reset: () => {
        setExprLatex('');
        if (typeof mf.setValue === 'function') {
          mf.setValue('', { mode: 'math', silenceNotifications: true });
        } else {
          mf.textContent = '';
        }
        forceMathMode();
      },
      getValue: () => {
        if (typeof mf.getValue === 'function') {
          return mf.getValue();
        }
        return exprLatex;
      },
      focus: focusMathField,
    };

    return () => {
      mf.removeEventListener('input', handleInput);
      mf.removeEventListener('keydown', handleKeyDownCapture, true);
      mf.removeEventListener('focusin', handleFocusIn);
    };
  }, [alpha, clearStaleResult, editorRef, exprLatex, isMathEditorVisible, justEvaluated, onUserFieldEdit, pressKey, setExprLatex]);

  // Keep MathfieldElement focused & blinking caret active on desktop (skip auto-focus on touch/coarse devices)
  useEffect(() => {
    if (!isMathEditorVisible) return;
    const mf = mfRef.current;
    if (!mf) return;
    enforceNoSoftKeyboard(mf);
    if (isCoarsePointerDevice() || document.visibilityState === 'hidden') return;
    const t = window.setTimeout(() => {
      if (isCoarsePointerDevice() || document.visibilityState === 'hidden') return;
      try {
        (mf as unknown as HTMLElement).focus?.({ preventScroll: true });
      } catch {
        mf.focus?.();
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [isMathEditorVisible]);

  // Suppress Android soft keyboard popup when backgrounding or resuming the installed PWA
  useEffect(() => {
    const mf = mfRef.current;
    if (!mf) return;

    const onVisibilityChange = () => {
      enforceNoSoftKeyboard(mf);
      if (document.visibilityState === 'hidden') {
        resumeSuppressFocusUntilRef.current = Date.now() + 650;
        blurMathFieldSink(mf);
      } else if (isCoarsePointerDevice()) {
        resumeSuppressFocusUntilRef.current = Date.now() + 450;
        blurMathFieldSink(mf);
      }
    };

    const onPageHide = () => {
      enforceNoSoftKeyboard(mf);
      resumeSuppressFocusUntilRef.current = Date.now() + 650;
      blurMathFieldSink(mf);
    };

    const onPageShow = () => {
      enforceNoSoftKeyboard(mf);
      if (isCoarsePointerDevice()) {
        resumeSuppressFocusUntilRef.current = Date.now() + 450;
        blurMathFieldSink(mf);
      }
    };

    const onWindowBlur = () => {
      if (isCoarsePointerDevice()) {
        enforceNoSoftKeyboard(mf);
        resumeSuppressFocusUntilRef.current = Date.now() + 650;
        blurMathFieldSink(mf);
      }
    };

    const onWindowFocus = () => {
      enforceNoSoftKeyboard(mf);
      if (isCoarsePointerDevice()) {
        resumeSuppressFocusUntilRef.current = Date.now() + 450;
        blurMathFieldSink(mf);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [isMathEditorVisible]);

  // Global physical keyboard fallback if user clicked empty casing glass instead of math-field
  useEffect(() => {
    if (!isMathEditorVisible) return;
    const onWinKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'MATH-FIELD' ||
          (typeof target.closest === 'function' && Boolean(target.closest('math-field'))))
      ) {
        return;
      }
      const isControlButton =
        target?.tagName === 'BUTTON' &&
        !target.classList?.contains('casio-key') &&
        !target.classList?.contains('dpad-btn');
      if (isControlButton) return;

      const mf = mfRef.current;
      if (!mf || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter' || (e.key === '=' && !alpha)) {
        e.preventDefault();
        pressKey('EQ');
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        pressKey('AC');
        return;
      }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey) {
        e.preventDefault();
        pressKey(e.key === 'ArrowLeft' ? 'LEFT' : 'RIGHT');
        return;
      }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && (justEvaluated || exprLatex.trim() === '')) {
        e.preventDefault();
        pressKey(e.key === 'ArrowUp' ? 'UP' : 'DOWN');
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        pressKey('DEL');
        return;
      }
      if (
        /^[0-9+\-*/^().!%a-zA-Z]$/.test(e.key) ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        enforceNoSoftKeyboard(mf);
        if (
          document.visibilityState === 'hidden' ||
          (isCoarsePointerDevice() && Date.now() < resumeSuppressFocusUntilRef.current)
        ) {
          return;
        }
        try {
          (mf as unknown as HTMLElement).focus?.({ preventScroll: true });
        } catch {
          mf.focus?.();
        }
      }
    };
    window.addEventListener('keydown', onWinKeyDown);
    return () => window.removeEventListener('keydown', onWinKeyDown);
  }, [alpha, exprLatex, isMathEditorVisible, justEvaluated, pressKey]);

  // Keep MathfieldElement synchronized when exprLatex updates externally (e.g. history re-insert)
  useEffect(() => {
    const mf = mfRef.current;
    if (!mf) return;
    if (typeof mf.getValue === 'function' && mf.getValue() !== exprLatex) {
      mf.setValue(exprLatex, { mode: 'math', silenceNotifications: true });
    }
  }, [exprLatex, isMathEditorVisible]);

  const activeResult = getActiveResultDisplay();
  const hasSdToggle =
    (mode === 'COMP' && evalResult?.exactLatex && evalResult.exactLatex !== evalResult.decimalLatex) ||
    (mode === 'EQN' && eqnState.screen === 'result' && eqnState.result?.items.some((i) => i.exactLatex)) ||
    (mode === 'TABLE' && tableState.screen === 'result');

  return (
    <section className={`lcd-shell ${poweredOff ? 'is-sleeping' : ''}`} aria-label="Calculator Display">
      {/* Top Casio Status Strip */}
      <div className="lcd-status-bar">
        <div className="lcd-badges-left" role="status" aria-live="polite">
          <span className={`lcd-badge badge-shift ${shift ? 'active' : ''}`}>S</span>
          <span className={`lcd-badge badge-alpha ${alpha ? 'active' : ''}`}>A</span>
          <span className={`lcd-badge ${hyp ? 'active' : ''}`}>HYP</span>
          <span className={`lcd-badge ${stoPending ? 'active' : ''}`}>STO</span>
          <span className={`lcd-badge ${rclPending ? 'active' : ''}`}>RCL</span>
          <span className={`lcd-badge ${!memory.M.decimal.isZero() ? 'active' : ''}`}>M</span>
        </div>
        <div className="lcd-badges-right">
          <button
            type="button"
            className={`lcd-mem-toggle ${showMemoryOverlay ? 'active' : ''}`}
            onMouseDown={keepFocus}
            onClick={toggleMemoryOverlay}
            disabled={poweredOff}
            aria-pressed={showMemoryOverlay}
            aria-label="Memory variables"
            title="Show all stored variables (A–F, X, Y, M, Ans)"
          >
            MEM
          </button>
          <span className="lcd-badge active">{setup.angleUnit === 'Deg' ? 'D' : setup.angleUnit === 'Rad' ? 'R' : 'G'}</span>
          {setup.numberFormat.type !== 'Norm' && (
            <span className="lcd-badge active">
              {setup.numberFormat.type === 'Fix' ? `FIX${setup.numberFormat.digits}` : `SCI${setup.numberFormat.digits}`}
            </span>
          )}
          <span className="lcd-badge active">{setup.ioMode === 'MthIO' ? 'Math' : 'Line'}</span>
          <span className="lcd-badge mode-pill active">{mode}</span>
        </div>
      </div>

      {/* Main LCD Screen Body */}
      <div className="lcd-pane">
        {poweredOff && (
          <div
            className="lcd-sleep-screen"
            role="button"
            tabIndex={0}
            aria-label="Calculator is sleeping. Activate to wake up."
            onClick={wakeUp}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') wakeUp();
            }}
          >
            <div className="sleep-brand">CASIO</div>
            <div className="sleep-subtitle">fx-570ES PLUS · Powered Off</div>
            <div className="sleep-hint">Tap [ON] to wake</div>
          </div>
        )}

        {!poweredOff && errorState && (
          <div className="lcd-error-screen" role="alert">
            <div className="lcd-error-title">{errorState.kind}</div>
            {errorState.detail && <div className="lcd-error-detail">{errorState.detail}</div>}
            <div className="lcd-error-actions">
              <button type="button" className="lcd-chip-btn" onMouseDown={keepFocus} onClick={() => pressKey('AC')}>
                [AC] : Cancel
              </button>
              <button type="button" className="lcd-chip-btn" onMouseDown={keepFocus} onClick={() => setErrorState(null)}>
                [◀][▶] : Edit
              </button>
            </div>
          </div>
        )}

        {showMemoryOverlay && (
          <div className="lcd-memory-overlay" data-testid="lcd-memory-overlay" role="region" aria-label="Memory Variables">
            <div className="lcd-memory-header">
              <span>
                {stoPending
                  ? 'STO ▸ Store to Variable'
                  : rclPending
                    ? 'RCL ▸ Recall Variable'
                    : 'MEMORY (A–F, X, Y, M, Ans)'}
              </span>
              <button type="button" className="lcd-mini-nav" onMouseDown={keepFocus} onClick={closeMemoryOverlay}>
                [AC] Close
              </button>
            </div>
            <div className="lcd-memory-grid">
              {MEMORY_DISPLAY_ORDER.map((reg) => {
                const stored = memory[reg];
                const formatted = formatMemoryCellValue(stored, setup);
                const nonZero = !stored.decimal.isZero();
                const disabledForSto = stoPending && reg === 'Ans';
                return (
                  <button
                    key={reg}
                    type="button"
                    disabled={disabledForSto}
                    className={`lcd-memory-cell ${nonZero ? 'is-nonzero' : ''}`}
                    onMouseDown={keepFocus}
                    onClick={() => {
                      if (reg === 'Ans') {
                        if (!stoPending) {
                          closeMemoryOverlay();
                          pressKey('ANS');
                        }
                        return;
                      }
                      if (stoPending) {
                        handleStoreVariable(reg);
                      } else {
                        handleRecallVariable(reg);
                      }
                    }}
                    title={
                      reg === 'Ans'
                        ? `Ans = ${formatted}`
                        : stoPending
                          ? `Store value into ${reg}`
                          : `Recall ${reg} (${formatted})`
                    }
                  >
                    <span className="mem-var-name">{reg}</span>
                    <span className="mem-var-val">{formatted}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Overlay Menus: MODE / SETUP / DRG / CLR / STAT_MENU */}
        {!poweredOff && !errorState && !showMemoryOverlay && overlay?.kind === 'MODE' && (
          <div className="lcd-menu" role="menu" aria-label="MODE Menu">
            <div className="lcd-menu-header">MODE</div>
            <div className="lcd-menu-grid">
              <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => selectCalcMode('COMP')}>
                <span>1: COMP</span>
                <small>Standard</small>
              </button>
              <button type="button" className="lcd-menu-item disabled" disabled aria-disabled="true">
                <span>2: CMPLX</span>
                <small>Soon</small>
              </button>
              <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => selectCalcMode('STAT')}>
                <span>3: STAT</span>
                <small>Stats/Reg</small>
              </button>
              <button type="button" className="lcd-menu-item disabled" disabled aria-disabled="true">
                <span>4: BASE-N</span>
                <small>Soon</small>
              </button>
              <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => selectCalcMode('EQN')}>
                <span>5: EQN</span>
                <small>Systems/Roots</small>
              </button>
              <button type="button" className="lcd-menu-item disabled" disabled aria-disabled="true">
                <span>6: MATRIX</span>
                <small>Soon</small>
              </button>
              <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => selectCalcMode('TABLE')}>
                <span>7: TABLE</span>
                <small>f(x) table</small>
              </button>
              <button type="button" className="lcd-menu-item disabled" disabled aria-disabled="true">
                <span>8: VECTOR</span>
                <small>Soon</small>
              </button>
            </div>
          </div>
        )}

        {!poweredOff && !errorState && !showMemoryOverlay && overlay?.kind === 'DRG' && (
          <div className="lcd-menu" role="menu" aria-label="DRG Angle Unit Menu">
            <div className="lcd-menu-header">
              <span>DRG▸ Angle Unit Override</span>
              <button type="button" className="lcd-mini-nav" onMouseDown={keepFocus} onClick={() => setOverlay(null)}>
                [AC] Cancel
              </button>
            </div>
            <div className="lcd-menu-grid single-col">
              <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(1)}>
                <span>1: °</span>
                <small>Degrees (insert °)</small>
              </button>
              <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(2)}>
                <span>2: r</span>
                <small>Radians (insert ʳ)</small>
              </button>
              <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(3)}>
                <span>3: g</span>
                <small>Gradians (insert ᵍ)</small>
              </button>
            </div>
          </div>
        )}

        {!poweredOff && !errorState && !showMemoryOverlay && overlay?.kind === 'SETUP' && (
          <div className="lcd-menu" role="menu" aria-label="SETUP Menu">
            <div className="lcd-menu-header">
              <span>SETUP {overlay.sub ? `› ${overlay.sub}` : `(Page ${overlay.page}/2)`}</span>
              <button
                type="button"
                className="lcd-mini-nav"
                onMouseDown={keepFocus}
                onClick={() => setOverlay({ kind: 'SETUP', page: overlay.page === 1 ? 2 : 1 })}
              >
                {overlay.page === 1 ? '▼ Page 2' : '▲ Page 1'}
              </button>
            </div>

            {overlay.sub === 'Fix' && (
              <div className="lcd-subprompt">
                <div>Fix 0~9? (Current: {setup.numberFormat.type === 'Fix' ? setup.numberFormat.digits : 'Norm'})</div>
                <div className="lcd-digit-row">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                    <button key={d} type="button" className="lcd-chip-btn" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(d)}>
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {overlay.sub === 'Sci' && (
              <div className="lcd-subprompt">
                <div>Sci 1~10? (0 = 10 sig digits)</div>
                <div className="lcd-digit-row">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
                    <button key={d} type="button" className="lcd-chip-btn" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(d)}>
                      {d === 0 ? '10' : d}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {overlay.sub === 'Norm' && (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(1)}>
                  <span>1: Norm 1</span>
                  <small>|x| &lt; 10⁻² → Sci</small>
                </button>
                <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(2)}>
                  <span>2: Norm 2</span>
                  <small>|x| &lt; 10⁻⁹ → Sci</small>
                </button>
              </div>
            )}

            {overlay.sub === 'Frac' && (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(1)}>
                  <span>1: ab/c</span>
                  <small>Mixed fraction</small>
                </button>
                <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(2)}>
                  <span>2: d/c</span>
                  <small>Improper fraction</small>
                </button>
              </div>
            )}

            {overlay.sub === 'StatFreq' && (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(1)}>
                  <span>1: ON</span>
                  <small>Show STAT FREQ</small>
                </button>
                <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(2)}>
                  <span>2: OFF</span>
                  <small>Hide STAT FREQ</small>
                </button>
              </div>
            )}

            {!overlay.sub && overlay.page === 1 && (
              <div className="lcd-menu-grid">
                <button type="button" className={`lcd-menu-item ${setup.ioMode === 'MthIO' ? 'selected' : ''}`} onMouseDown={keepFocus} onClick={() => handleOverlayDigit(1)}>
                  <span>1: MthIO</span>
                  <small>Natural display</small>
                </button>
                <button type="button" className={`lcd-menu-item ${setup.ioMode === 'LineIO' ? 'selected' : ''}`} onMouseDown={keepFocus} onClick={() => handleOverlayDigit(2)}>
                  <span>2: LineIO</span>
                  <small>Linear output</small>
                </button>
                <button type="button" className={`lcd-menu-item ${setup.angleUnit === 'Deg' ? 'selected' : ''}`} onMouseDown={keepFocus} onClick={() => handleOverlayDigit(3)}>
                  <span>3: Deg</span>
                  <small>Degrees</small>
                </button>
                <button type="button" className={`lcd-menu-item ${setup.angleUnit === 'Rad' ? 'selected' : ''}`} onMouseDown={keepFocus} onClick={() => handleOverlayDigit(4)}>
                  <span>4: Rad</span>
                  <small>Radians</small>
                </button>
                <button type="button" className={`lcd-menu-item ${setup.angleUnit === 'Gra' ? 'selected' : ''}`} onMouseDown={keepFocus} onClick={() => handleOverlayDigit(5)}>
                  <span>5: Gra</span>
                  <small>Gradians</small>
                </button>
                <button type="button" className={`lcd-menu-item ${setup.numberFormat.type === 'Fix' ? 'selected' : ''}`} onMouseDown={keepFocus} onClick={() => handleOverlayDigit(6)}>
                  <span>6: Fix</span>
                  <small>Decimal places</small>
                </button>
                <button type="button" className={`lcd-menu-item ${setup.numberFormat.type === 'Sci' ? 'selected' : ''}`} onMouseDown={keepFocus} onClick={() => handleOverlayDigit(7)}>
                  <span>7: Sci</span>
                  <small>Sig digits</small>
                </button>
                <button type="button" className={`lcd-menu-item ${setup.numberFormat.type === 'Norm' ? 'selected' : ''}`} onMouseDown={keepFocus} onClick={() => handleOverlayDigit(8)}>
                  <span>8: Norm</span>
                  <small>10⁻² / 10⁻⁹</small>
                </button>
              </div>
            )}

            {!overlay.sub && overlay.page === 2 && (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(1)}>
                  <span>1: ab/c ↔ d/c</span>
                  <small>Current: {setup.fractionFormat}</small>
                </button>
                <button type="button" className="lcd-menu-item" onMouseDown={keepFocus} onClick={() => handleOverlayDigit(3)}>
                  <span>3: STAT FREQ</span>
                  <small>Current: {setup.statFreq ? 'ON' : 'OFF'}</small>
                </button>
              </div>
            )}
          </div>
        )}

        {!poweredOff && !errorState && !showMemoryOverlay && overlay?.kind === 'CLR' && (
          <div className="lcd-menu" role="menu" aria-label="CLR Menu">
            <div className="lcd-menu-header">CLR (Clear)</div>
            {overlay.confirmTarget ? (
              <div className="lcd-subprompt">
                <div>
                  Reset {overlay.confirmTarget === 1 ? 'Setup' : overlay.confirmTarget === 2 ? 'Memory' : 'All'}?
                </div>
                <div className="lcd-error-actions">
                  <button type="button" className="lcd-chip-btn" onClick={() => performClear(overlay.confirmTarget!)}>
                    [=] : Yes
                  </button>
                  <button type="button" className="lcd-chip-btn" onClick={() => setOverlay(null)}>
                    [AC] : Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(1)}>
                  <span>1: Setup</span>
                  <small>Deg / MthIO / Norm</small>
                </button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(2)}>
                  <span>2: Memory</span>
                  <small>A–F, X, Y, M, Ans</small>
                </button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(3)}>
                  <span>3: All</span>
                  <small>Setup + Mem + Hist</small>
                </button>
              </div>
            )}
          </div>
        )}

        {!poweredOff && !errorState && !showMemoryOverlay && overlay?.kind === 'STAT_MENU' && (
          <div className="lcd-menu" role="menu" aria-label="STAT Menu">
            <div className="lcd-menu-header">
              <span>STAT {overlay.sub ? `› ${overlay.sub}` : ''}</span>
              {overlay.sub && (
                <button type="button" className="lcd-mini-nav" onClick={() => setOverlay({ kind: 'STAT_MENU' })}>
                  ◀ Back
                </button>
              )}
            </div>
            {!overlay.sub ? (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(1)}><span>1: Type</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(2)}><span>2: Data</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(3)}><span>3: Sum</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(4)}><span>4: Var</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(5)}>
                  <span>{statState.type === 1 ? '5: Distr' : '5: Reg'}</span>
                </button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(6)}><span>6: MinMax</span></button>
              </div>
            ) : overlay.sub === 'Sum' ? (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(1)}><span>1: Σx²</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(2)}><span>2: Σx</span></button>
                {statState.type !== 1 && (
                  <>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(3)}><span>3: Σy²</span></button>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(4)}><span>4: Σy</span></button>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(5)}><span>5: Σxy</span></button>
                  </>
                )}
              </div>
            ) : overlay.sub === 'Var' ? (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(1)}><span>1: n</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(2)}><span>2: x̄</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(3)}><span>3: σx</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(4)}><span>4: sx</span></button>
                {statState.type !== 1 && (
                  <>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(5)}><span>5: ȳ</span></button>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(6)}><span>6: σy</span></button>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(7)}><span>7: sy</span></button>
                  </>
                )}
              </div>
            ) : overlay.sub === 'Distr' ? (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(1)}><span>1: P(</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(2)}><span>2: Q(</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(3)}><span>3: R(</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(4)}><span>4: ▸t</span></button>
              </div>
            ) : overlay.sub === 'Reg' ? (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(1)}><span>1: A</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(2)}><span>2: B</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(3)}>
                  <span>{statState.type === 3 ? '3: C' : '3: r'}</span>
                </button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(4)}><span>4: x̂</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(5)}><span>5: ŷ</span></button>
              </div>
            ) : (
              <div className="lcd-menu-grid">
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(1)}><span>1: minX</span></button>
                <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(2)}><span>2: maxX</span></button>
                {statState.type === 1 && (
                  <>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(3)}><span>3: Q₁</span></button>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(4)}><span>4: Med</span></button>
                    <button type="button" className="lcd-menu-item" onClick={() => handleOverlayDigit(5)}><span>5: Q₃</span></button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* CALC / SOLVE Interactive Prompt */}
        {!poweredOff && !errorState && !showMemoryOverlay && !overlay && promptFlow && (
          <div className="lcd-prompt-flow">
            <div className="lcd-prompt-header">
              <span>{promptFlow.kind === 'SOLVE' ? 'SOLVE for X' : 'CALC'}</span>
              <button type="button" className="lcd-mini-nav" onClick={() => setPromptFlow(null)}>
                [AC] Exit
              </button>
            </div>
            <div className="lcd-prompt-expr">
              <StaticMath latex={promptFlow.latex} />
            </div>
            {!promptFlow.result ? (
              <div className="lcd-prompt-ask">
                <label className="lcd-prompt-label" htmlFor="casio-prompt-input">
                  {promptFlow.vars[promptFlow.stepIndex] === 'X' && promptFlow.kind === 'SOLVE'
                    ? 'Solve for X (initial guess)?'
                    : `${promptFlow.vars[promptFlow.stepIndex]}?`}
                </label>
                <div className="lcd-prompt-row">
                  <input
                    id="casio-prompt-input"
                    type="text"
                    className="lcd-inline-input"
                    placeholder={formatDecimalOutput(memory[promptFlow.vars[promptFlow.stepIndex]].decimal, setup.numberFormat).plain}
                    value={promptFlow.inputBuffer}
                    onChange={(e) => setPromptFlow({ ...promptFlow, inputBuffer: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitPromptStep(promptFlow);
                    }}
                  />
                  <button type="button" className="lcd-chip-btn" onClick={() => commitPromptStep(promptFlow)}>
                    = Next
                  </button>
                </div>
              </div>
            ) : promptFlow.result.kind === 'SOLVE' ? (
              <div className="lcd-solve-result">
                <div className="lcd-solve-line">
                  <span>X =</span>
                  <StaticMath latex={promptFlow.result.rootLatex} />
                </div>
                <div className="lcd-solve-residual">
                  <span>L−R =</span>
                  <StaticMath latex={promptFlow.result.residualLatex} />
                </div>
              </div>
            ) : (
              <div className="lcd-result-line">
                <StaticMath latex={activeResult.latex} />
              </div>
            )}
          </div>
        )}

        {/* STAT Mode Screens */}
        {!poweredOff && !errorState && !showMemoryOverlay && !overlay && !promptFlow && mode === 'STAT' && statState.screen === 'type' && (
          <div className="lcd-menu" role="menu" aria-label="STAT Type">
            <div className="lcd-menu-header">STAT Type</div>
            <div className="lcd-menu-grid">
              {STAT_TYPE_ITEMS.map((item) => (
                <button key={item.type} type="button" className="lcd-menu-item" onClick={() => selectStatType(item.type)}>
                  <span>{item.label}</span>
                  <small>{item.formula}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        {!poweredOff && !errorState && !showMemoryOverlay && !overlay && !promptFlow && mode === 'STAT' && statState.screen === 'data' && (
          <div className="lcd-table-editor">
            <div className="lcd-prompt-header">
              <span>STAT Data ({STAT_TYPE_ITEMS.find((t) => t.type === statState.type)?.label})</span>
              <div className="lcd-mini-actions">
                <button
                  type="button"
                  className="lcd-mini-nav"
                  onClick={() => setStatState((s) => ({ ...s, rows: [...s.rows, { x: '', y: '', freq: '1' }] }))}
                >
                  + Row
                </button>
                <button
                  type="button"
                  className="lcd-mini-nav"
                  onClick={() => setStatState((s) => ({ ...s, screen: 'calc' }))}
                >
                  [AC] Calc
                </button>
              </div>
            </div>
            <div className="lcd-scroll-table">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>x</th>
                    {statState.type !== 1 && <th>y</th>}
                    {setup.statFreq && <th>FREQ</th>}
                  </tr>
                </thead>
                <tbody>
                  {statState.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="row-idx">{idx + 1}</td>
                      <td>
                        <input
                          type="text"
                          aria-label={`STAT row ${idx + 1} x`}
                          className={`lcd-cell-input ${statState.activeRow === idx && statState.activeCol === 'x' ? 'focused' : ''}`}
                          value={row.x}
                          onFocus={() => setStatState((s) => ({ ...s, activeRow: idx, activeCol: 'x' }))}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStatState((s) => {
                              const rows = [...s.rows];
                              rows[idx] = { ...rows[idx], x: val };
                              return { ...s, rows };
                            });
                          }}
                        />
                      </td>
                      {statState.type !== 1 && (
                        <td>
                          <input
                            type="text"
                            aria-label={`STAT row ${idx + 1} y`}
                            className={`lcd-cell-input ${statState.activeRow === idx && statState.activeCol === 'y' ? 'focused' : ''}`}
                            value={row.y}
                            onFocus={() => setStatState((s) => ({ ...s, activeRow: idx, activeCol: 'y' }))}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStatState((s) => {
                                const rows = [...s.rows];
                                rows[idx] = { ...rows[idx], y: val };
                                return { ...s, rows };
                              });
                            }}
                          />
                        </td>
                      )}
                      {setup.statFreq && (
                        <td>
                          <input
                            type="text"
                            aria-label={`STAT row ${idx + 1} freq`}
                            className={`lcd-cell-input ${statState.activeRow === idx && statState.activeCol === 'freq' ? 'focused' : ''}`}
                            value={row.freq}
                            onFocus={() => setStatState((s) => ({ ...s, activeRow: idx, activeCol: 'freq' }))}
                            onChange={(e) => {
                              const val = e.target.value;
                              setStatState((s) => {
                                const rows = [...s.rows];
                                rows[idx] = { ...rows[idx], freq: val };
                                return { ...s, rows };
                              });
                            }}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* EQN Mode Screens */}
        {!poweredOff && !errorState && !showMemoryOverlay && !overlay && !promptFlow && mode === 'EQN' && eqnState.screen === 'type' && (
          <div className="lcd-menu" role="menu" aria-label="EQN Type">
            <div className="lcd-menu-header">EQN Solver</div>
            <div className="lcd-menu-grid single-col">
              {EQN_TYPE_ITEMS.map((item) => (
                <button key={item.type} type="button" className="lcd-menu-item" onClick={() => selectEqnType(item.type)}>
                  <span>{item.label}</span>
                  <small>{item.desc}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        {!poweredOff && !errorState && !showMemoryOverlay && !overlay && !promptFlow && mode === 'EQN' && eqnState.screen === 'coeff' && (
          <div className="lcd-table-editor">
            <div className="lcd-prompt-header">
              <span>{EQN_TYPE_ITEMS.find((t) => t.type === eqnState.type)?.label}</span>
              <div className="lcd-mini-actions">
                <button type="button" className="lcd-mini-nav" onClick={() => setEqnState((s) => ({ ...s, screen: 'type' }))}>
                  Type
                </button>
                <button type="button" className="lcd-chip-btn" onClick={() => runEqnSolve()}>
                  = Solve
                </button>
              </div>
            </div>
            <div className="lcd-scroll-table">
              <table>
                <thead>
                  <tr>
                    {eqnState.type === 1 && (
                      <>
                        <th>#</th><th>a</th><th>b</th><th>c</th>
                      </>
                    )}
                    {eqnState.type === 2 && (
                      <>
                        <th>#</th><th>a</th><th>b</th><th>c</th><th>d</th>
                      </>
                    )}
                    {eqnState.type === 3 && (
                      <>
                        <th>a</th><th>b</th><th>c</th>
                      </>
                    )}
                    {eqnState.type === 4 && (
                      <>
                        <th>a</th><th>b</th><th>c</th><th>d</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {eqnState.coeffs.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {(eqnState.type === 1 || eqnState.type === 2) && <td className="row-idx">{rIdx + 1}</td>}
                      {row.map((val, cIdx) => (
                        <td key={cIdx}>
                          <input
                            type="text"
                            aria-label={`EQN r${rIdx + 1} c${cIdx + 1}`}
                            placeholder="0"
                            className={`lcd-cell-input ${eqnState.activeRow === rIdx && eqnState.activeCol === cIdx ? 'focused' : ''}`}
                            value={val}
                            onFocus={() => setEqnState((s) => ({ ...s, activeRow: rIdx, activeCol: cIdx }))}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setEqnState((s) => {
                                const coeffs = s.coeffs.map((r) => [...r]);
                                coeffs[rIdx][cIdx] = nextVal;
                                return { ...s, coeffs };
                              });
                            }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!poweredOff && !errorState && !showMemoryOverlay && !overlay && !promptFlow && mode === 'EQN' && eqnState.screen === 'result' && eqnState.result && (
          <div className="lcd-eqn-results">
            <div className="lcd-prompt-header">
              <span>EQN Solution</span>
              <button type="button" className="lcd-mini-nav" onClick={() => setEqnState((s) => ({ ...s, screen: 'coeff' }))}>
                Edit Coeffs
              </button>
            </div>
            {eqnState.result.status !== 'unique' ? (
              <div className="lcd-solve-line">
                {eqnState.result.status === 'no-solution' ? 'No Solution' : 'Infinite Solutions'}
              </div>
            ) : (
              <div className="lcd-eqn-list">
                {eqnState.result.items.map((item) => {
                  const showEx = !eqnState.sdDecimal && item.exactLatex;
                  const latex = showEx ? item.exactLatex! : item.decimalLatex;
                  return (
                    <div key={item.label} className="lcd-eqn-item">
                      <span className="eqn-label">{item.label} =</span>
                      <StaticMath latex={latex} className="eqn-val" />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TABLE Range & Results */}
        {!poweredOff && !errorState && !showMemoryOverlay && !overlay && !promptFlow && mode === 'TABLE' && tableState.screen === 'range' && (
          <div className="lcd-table-range">
            <div className="lcd-prompt-header">
              <span>TABLE Range</span>
              <button type="button" className="lcd-chip-btn" onClick={() => runTableGenerate()}>
                = Build Table
              </button>
            </div>
            <div className="lcd-range-grid">
              {(['start', 'end', 'step'] as const).map((field) => (
                <label key={field} className="lcd-range-row">
                  <span>{field[0].toUpperCase() + field.slice(1)}?</span>
                  <input
                    type="text"
                    aria-label={`Table ${field}`}
                    className={`lcd-inline-input ${tableState.activeRangeField === field ? 'focused' : ''}`}
                    value={tableState[field]}
                    onFocus={() => setTableState((t) => ({ ...t, activeRangeField: field }))}
                    onChange={(e) => setTableState((t) => ({ ...t, [field]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {!poweredOff && !errorState && !showMemoryOverlay && !overlay && !promptFlow && mode === 'TABLE' && tableState.screen === 'result' && (
          <div className="lcd-table-editor">
            <div className="lcd-prompt-header">
              <span>TABLE f(X)</span>
              <button type="button" className="lcd-mini-nav" onClick={() => setTableState((t) => ({ ...t, screen: 'expr' }))}>
                Edit f(X)
              </button>
            </div>
            <div className="lcd-scroll-table">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>X</th>
                    <th>f(X)</th>
                  </tr>
                </thead>
                <tbody>
                  {tableState.rows.map((r) => (
                    <tr key={r.index}>
                      <td className="row-idx">{r.index}</td>
                      <td>
                        <StaticMath latex={r.xLatex} />
                      </td>
                      <td>
                        {r.error ? (
                          <span className="table-cell-err">{r.error}</span>
                        ) : (
                          <StaticMath latex={!tableState.sdDecimal && r.exactLatex ? r.exactLatex : r.decimalLatex} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Natural-V.P.A.M. Editable <math-field> for COMP / STAT calc / TABLE f(X) */}
        {isMathEditorVisible && (
          <div className="lcd-math-workspace" hidden={showMemoryOverlay}>
            {mode === 'STAT' && (
              <div className="lcd-stat-toolbar">
                <span>STAT Calc</span>
                <div className="lcd-mini-actions">
                  <button type="button" className="lcd-mini-nav" onClick={() => setStatState((s) => ({ ...s, screen: 'data' }))}>
                    Data
                  </button>
                  <button type="button" className="lcd-mini-nav" onClick={() => setOverlay({ kind: 'STAT_MENU' })}>
                    STAT Menu
                  </button>
                </div>
              </div>
            )}
            {mode === 'TABLE' && <div className="lcd-table-prefix">f(X) =</div>}

            <div
              className={`lcd-input-wrap ${justEvaluated ? 'is-evaluated' : ''}`}
              onPointerDown={() => {
                if (justEvaluated) {
                  clearStaleResult();
                }
              }}
            >
              {/* @ts-expect-error math-field custom element registered by MathLive */}
              <math-field
                ref={(el: MathfieldElement | null) => {
                  mfRef.current = el;
                }}
                class={`casio-math-field${justEvaluated ? ' is-evaluated' : ''}`}
                aria-label="Mathematical expression input"
                math-virtual-keyboard-policy="manual"
                virtualkeyboardpolicy="manual"
                inputmode="none"
              />
            </div>

            {statusNotice && <div className="lcd-notice">{statusNotice}</div>}

            {activeResult.latex && mode !== 'TABLE' && (
              <div className="lcd-result-line" data-testid="lcd-result">
                {displayMode === 'decimal' && evalResult?.exactLatex && <span className="approx-badge">≈</span>}
                <StaticMath latex={activeResult.latex} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Display Action Bar: OneNote MathML Copy + Toggle + Quick S<=>D */}
      <div className="lcd-action-bar">
        <button
          type="button"
          className="copy-math-btn"
          onMouseDown={keepFocus}
          onClick={() => void handleCopyMath()}
          disabled={poweredOff}
          title="Copies standard Presentation MathML + plain text for OneNote Ctrl+V"
        >
          <span>Copy Math</span>
          <span className="onenote-tag">OneNote ⌘/Ctrl+V</span>
        </button>

        <button
          type="button"
          className="action-pill"
          onMouseDown={keepFocus}
          onClick={toggleCopyMode}
          disabled={poweredOff}
          title="Toggle OneNote copy format"
        >
          {copyMode === 'equation' ? 'Expr = Ans' : 'Ans only'}
        </button>

        {hasSdToggle && !poweredOff && (
          <button
            type="button"
            className="action-pill sd-pill"
            onMouseDown={keepFocus}
            onClick={() => pressKey('SD')}
            title="Toggle Exact ↔ Decimal"
          >
            S⇔D
          </button>
        )}
      </div>

      {copyFeedback && (
        <div className="copy-toast" role="status" aria-live="polite">
          {copyFeedback}
        </div>
      )}
    </section>
  );
};
