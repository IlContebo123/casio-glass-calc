import { useCallback, useEffect, useRef, useState } from 'react';
import Decimal from 'decimal.js';
import type { CasioKeyId } from '../data/keypadLayout';
import { CasioError, isCasioError } from '../math/errors';
import { extractVariables, parseCasioLatex } from '../math/casioParser';
import { createDefaultMemory, createDefaultSetup, evaluateExpression, formatDecimalOutput } from '../math/evaluator';
import { solveEquation } from '../math/solver';
import { EqnSolveResult, solveCubic, solveLinearSystem, solveQuadratic } from '../math/eqnSolver';
import { TableRowResult, generateFunctionTable } from '../math/tableEngine';
import { exactFromInt } from '../math/surd';
import type {
  CalcMode,
  CasioErrorState,
  EqnType,
  EvalResult,
  HistoryEntry,
  MemoryState,
  SetupState,
  StatRow,
  StatType,
  StoredValue,
  VarName,
} from '../math/types';
import { VAR_NAMES } from '../math/types';
import { CopyPayloadMode, buildMathClipboardPayload, latexToPlainFallback, writeMathToClipboard } from '../clipboard/mathClipboard';

export interface MathFieldBridge {
  insert: (latex: string, opts?: { focus?: boolean }) => void;
  deleteBackward: () => void;
  moveCursor: (dir: 'left' | 'right' | 'up' | 'down') => void;
  moveToStart: () => void;
  moveToEnd: () => void;
  setValue: (latex: string) => void;
  reset?: () => void;
  getValue: () => string;
  focus: () => void;
}

export type ThemeMode = 'auto' | 'light' | 'dark';
export type GlassSkin = 'liquid' | 'solid' | 'classic';

export type ActiveOverlay =
  | null
  | { kind: 'MODE' }
  | { kind: 'SETUP'; page: 1 | 2; sub?: 'Fix' | 'Sci' | 'Norm' | 'Frac' | 'StatFreq' }
  | { kind: 'CLR'; confirmTarget?: 1 | 2 | 3 }
  | { kind: 'STAT_MENU'; sub?: 'Sum' | 'Var' | 'Reg' | 'Distr' | 'MinMax' }
  | { kind: 'DRG' };

export interface PromptFlow {
  kind: 'CALC' | 'SOLVE';
  latex: string;
  vars: VarName[];
  stepIndex: number;
  values: Partial<Record<VarName, StoredValue>>;
  inputBuffer: string;
  result?:
    | { kind: 'CALC'; evalResult: EvalResult }
    | { kind: 'SOLVE'; rootLatex: string; rootPlain: string; residualLatex: string; residualPlain: string; rootDecimal: Decimal };
}

export interface StatState {
  screen: 'type' | 'data' | 'calc';
  type: StatType;
  rows: StatRow[];
  activeRow: number;
  activeCol: 'x' | 'y' | 'freq';
}

export interface EqnState {
  screen: 'type' | 'coeff' | 'result';
  type: EqnType;
  coeffs: string[][];
  activeRow: number;
  activeCol: number;
  result: EqnSolveResult | null;
  sdDecimal: boolean;
}

export interface TableState {
  screen: 'expr' | 'range' | 'result';
  fnLatex: string;
  start: string;
  end: string;
  step: string;
  activeRangeField: 'start' | 'end' | 'step';
  rows: TableRowResult[];
  sdDecimal: boolean;
}

const STORAGE_KEYS = {
  setup: 'casio_glass_setup_v1',
  memory: 'casio_glass_memory_v1',
  history: 'casio_glass_history_v1',
  prefs: 'casio_glass_prefs_v1',
};

function serializeMemory(mem: MemoryState): string {
  const obj: Record<string, string> = {};
  for (const k of [...VAR_NAMES, 'Ans'] as const) {
    obj[k] = mem[k].decimal.toString();
  }
  return JSON.stringify(obj);
}

function loadMemory(): MemoryState {
  const base = createDefaultMemory();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.memory);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Record<string, string>;
    for (const k of [...VAR_NAMES, 'Ans'] as const) {
      if (parsed[k]) {
        const d = new Decimal(parsed[k]);
        base[k] = { decimal: d, exact: d.isInteger() ? exactFromInt(BigInt(d.toFixed(0))) : null };
      }
    }
  } catch {
    return base;
  }
  return base;
}

function loadSetup(): SetupState {
  const base = createDefaultSetup();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.setup);
    if (!raw) return base;
    return { ...base, ...(JSON.parse(raw) as Partial<SetupState>) };
  } catch {
    return base;
  }
}

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const arr = JSON.parse(raw) as HistoryEntry[];
    return Array.isArray(arr) ? arr.slice(0, 60) : [];
  } catch {
    return [];
  }
}

interface StoredPrefs {
  themeMode: ThemeMode;
  skin: GlassSkin;
  showHints: boolean;
  copyMode: CopyPayloadMode;
  compact: boolean;
}

function loadPrefs(): StoredPrefs {
  const defaults: StoredPrefs = {
    themeMode: 'auto',
    skin: 'liquid',
    showHints: false,
    copyMode: 'equation',
    compact: false,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.prefs);
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<
      Omit<StoredPrefs, 'skin'> & { theme?: 'light' | 'dark'; skin?: string }
    >;
    const themeMode: ThemeMode =
      p.themeMode === 'light' || p.themeMode === 'dark' || p.themeMode === 'auto'
        ? p.themeMode
        : p.theme === 'dark'
          ? 'dark'
          : p.theme === 'light'
            ? 'light'
            : 'auto';
    const skin: GlassSkin =
      p.skin === 'classic'
        ? 'classic'
        : p.skin === 'solid' || p.skin === 'aqua'
          ? 'solid'
          : 'liquid';
    return {
      themeMode,
      skin,
      showHints: Boolean(p.showHints),
      copyMode: p.copyMode === 'result' ? 'result' : 'equation',
      compact: Boolean(p.compact),
    };
  } catch {
    return defaults;
  }
}

function makeDefaultStatRows(): StatRow[] {
  return Array.from({ length: 4 }, () => ({ x: '', y: '', freq: '1' }));
}

function makeDefaultEqnCoeffs(type: EqnType): string[][] {
  if (type === 1) return [['', '', ''], ['', '', '']];
  if (type === 2) return [['', '', '', ''], ['', '', '', ''], ['', '', '', '']];
  if (type === 3) return [['', '', '']];
  return [['', '', '', '']];
}

export function useCalculator() {
  const initialPrefs = useRef(loadPrefs());
  const [mode, setMode] = useState<CalcMode>('COMP');
  const [setup, setSetup] = useState<SetupState>(() => loadSetup());
  const [memory, setMemory] = useState<MemoryState>(() => loadMemory());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);

  const [exprLatex, setExprLatex] = useState<string>('');
  const [lastEvalLatex, setLastEvalLatex] = useState<string>('');
  const [evalResult, setEvalResult] = useState<EvalResult | null>(null);
  const [displayMode, setDisplayMode] = useState<'exact' | 'mixed' | 'decimal'>('exact');
  const [engShift, setEngShift] = useState<number>(0);
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);
  const [poweredOff, setPoweredOff] = useState<boolean>(false);

  const [shift, setShift] = useState<boolean>(false);
  const [alpha, setAlpha] = useState<boolean>(false);
  const [hyp, setHyp] = useState<boolean>(false);
  const [stoPending, setStoPending] = useState<boolean>(false);
  const [rclPending, setRclPending] = useState<boolean>(false);
  const [memoryOverlayOpen, setMemoryOverlayOpen] = useState<boolean>(false);

  const [overlay, setOverlay] = useState<ActiveOverlay>(null);
  const [errorState, setErrorState] = useState<CasioErrorState | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [promptFlow, setPromptFlow] = useState<PromptFlow | null>(null);

  const [statState, setStatState] = useState<StatState>({
    screen: 'type',
    type: 1,
    rows: makeDefaultStatRows(),
    activeRow: 0,
    activeCol: 'x',
  });

  const [eqnState, setEqnState] = useState<EqnState>({
    screen: 'type',
    type: 1,
    coeffs: makeDefaultEqnCoeffs(1),
    activeRow: 0,
    activeCol: 0,
    result: null,
    sdDecimal: false,
  });

  const [tableState, setTableState] = useState<TableState>({
    screen: 'expr',
    fnLatex: '',
    start: '1',
    end: '5',
    step: '1',
    activeRangeField: 'start',
    rows: [],
    sdDecimal: false,
  });

  const [themeMode, setThemeMode] = useState<ThemeMode>(initialPrefs.current.themeMode);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const [skin, setSkin] = useState<GlassSkin>(initialPrefs.current.skin);
  const [showHints, setShowHints] = useState<boolean>(initialPrefs.current.showHints);
  const [copyMode, setCopyMode] = useState<CopyPayloadMode>(initialPrefs.current.copyMode);
  const [compact, setCompact] = useState<boolean>(initialPrefs.current.compact);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const editorRef = useRef<MathFieldBridge | null>(null);

  const resolvedTheme: 'light' | 'dark' =
    themeMode === 'auto' ? (systemPrefersDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    mq.addListener(handler);
    return () => mq.removeListener(handler);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.setup, JSON.stringify(setup));
    } catch {
      // ignore storage errors
    }
  }, [setup]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.memory, serializeMemory(memory));
    } catch {
      // ignore
    }
  }, [memory]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 60)));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.prefs,
        JSON.stringify({ themeMode, skin, showHints, copyMode, compact }),
      );
    } catch {
      // ignore
    }
  }, [themeMode, skin, showHints, copyMode, compact]);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
  }, []);

  const clearModifiers = useCallback(() => {
    setShift(false);
    setAlpha(false);
    setHyp(false);
    setStoPending(false);
    setRclPending(false);
  }, []);

  const clearStaleResult = useCallback(() => {
    setEvalResult(null);
    setEngShift(0);
    setJustEvaluated(false);
    setHistoryIndex(null);
  }, []);

  const setFieldContent = useCallback((latex: string) => {
    setExprLatex(latex);
    if (latex === '' && editorRef.current?.reset) {
      editorRef.current.reset();
    } else {
      editorRef.current?.setValue?.(latex);
    }
  }, []);

  const onUserFieldEdit = useCallback(
    (latex: string) => {
      setExprLatex(latex);
      if (justEvaluated) {
        setEvalResult(null);
        setEngShift(0);
        setJustEvaluated(false);
        setHistoryIndex(null);
      }
    },
    [justEvaluated],
  );

  const applyKeyLatex = useCallback(
    (latex: string, behavior: 'insert' | 'replace' | 'chainAns') => {
      if (behavior === 'chainAns') {
        clearStaleResult();
        if (editorRef.current) {
          editorRef.current.setValue?.('\\Ans');
          editorRef.current.moveToEnd?.();
          editorRef.current.insert?.(latex, { focus: true });
        } else {
          setExprLatex(`\\Ans${latex}`);
        }
        return;
      }
      if (behavior === 'replace') {
        clearStaleResult();
        if (editorRef.current) {
          if (editorRef.current.reset) {
            editorRef.current.reset();
          } else {
            editorRef.current.setValue?.('');
          }
          editorRef.current.insert?.(latex, { focus: true });
        } else {
          setExprLatex(latex);
        }
        return;
      }
      if (justEvaluated) {
        clearStaleResult();
      }
      if (editorRef.current) {
        editorRef.current.insert?.(latex, { focus: true });
      } else {
        setExprLatex((prev) => `${prev}${latex}`);
      }
    },
    [clearStaleResult, justEvaluated],
  );

  const insertIntoField = useCallback(
    (latex: string, replaceIfFresh = false) => {
      applyKeyLatex(latex, justEvaluated && replaceIfFresh ? 'replace' : 'insert');
    },
    [applyKeyLatex, justEvaluated],
  );

  const readCurrentLatex = useCallback((): string => {
    const bridgeVal = editorRef.current?.getValue?.();
    return bridgeVal !== undefined && bridgeVal !== '' ? bridgeVal : exprLatex;
  }, [exprLatex]);

  const pushHistory = useCallback(
    (expr: string, res: EvalResult, dispMode: 'exact' | 'mixed' | 'decimal', calcMode: CalcMode) => {
      const resultLatex =
        dispMode === 'mixed' && res.mixedLatex
          ? res.mixedLatex
          : dispMode === 'exact' && res.exactLatex
            ? res.exactLatex
            : res.decimalLatex;
      const resultPlain =
        dispMode === 'mixed' && res.mixedPlain
          ? res.mixedPlain
          : dispMode === 'exact' && res.exactPlain
            ? res.exactPlain
            : res.decimalPlain;
      const entry: HistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        mode: calcMode,
        expressionLatex: expr,
        expressionPlain: latexToPlainFallback(expr),
        resultLatex,
        resultPlain,
        decimalLatex: res.decimalLatex,
        decimalPlain: res.decimalPlain,
        exactLatex: res.exactLatex,
        exactPlain: res.exactPlain,
        mixedLatex: res.mixedLatex,
        mixedPlain: res.mixedPlain,
        decimalValue: res.decimalValue.toString(),
        defaultDisplay: dispMode,
        timestamp: Date.now(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 60));
    },
    [],
  );

  const loadHistoryEntryAtIndex = useCallback(
    (idx: number) => {
      const entry = history[idx];
      if (!entry) return;
      let decVal = new Decimal(0);
      try {
        decVal = new Decimal(entry.decimalValue ?? entry.decimalPlain);
      } catch {
        decVal = new Decimal(0);
      }
      const dispMode: 'exact' | 'mixed' | 'decimal' =
        entry.defaultDisplay ??
        (entry.exactLatex && entry.resultLatex === entry.exactLatex ? 'exact' : 'decimal');
      const restored: EvalResult = {
        exactLatex: entry.exactLatex,
        mixedLatex: entry.mixedLatex ?? null,
        exactPlain: entry.exactPlain,
        mixedPlain: entry.mixedPlain ?? null,
        decimalLatex: entry.decimalLatex,
        decimalPlain: entry.decimalPlain,
        lineLatex: entry.resultLatex,
        decimalValue: decVal,
        exactValue: null,
        defaultDisplay: dispMode,
      };
      setFieldContent(entry.expressionLatex);
      setLastEvalLatex(entry.expressionLatex);
      setEvalResult(restored);
      setDisplayMode(dispMode);
      setEngShift(0);
      setJustEvaluated(true);
      setHistoryIndex(idx);
    },
    [history, setFieldContent],
  );

  const getActiveResultDisplay = useCallback((): { latex: string; plain: string } => {
    if (promptFlow?.result?.kind === 'SOLVE') {
      return {
        latex: `X=${promptFlow.result.rootLatex}`,
        plain: `X=${promptFlow.result.rootPlain}`,
      };
    }
    if (promptFlow?.result?.kind === 'CALC') {
      const r = promptFlow.result.evalResult;
      return {
        latex:
          displayMode === 'mixed' && r.mixedLatex
            ? r.mixedLatex
            : displayMode === 'exact' && r.exactLatex
              ? r.exactLatex
              : r.decimalLatex,
        plain:
          displayMode === 'mixed' && r.mixedPlain
            ? r.mixedPlain
            : displayMode === 'exact' && r.exactPlain
              ? r.exactPlain
              : r.decimalPlain,
      };
    }
    if (mode === 'EQN' && eqnState.screen === 'result' && eqnState.result) {
      if (eqnState.result.status !== 'unique') {
        const msg = eqnState.result.status === 'no-solution' ? 'No\\ Solution' : 'Infinite\\ Sol';
        return { latex: msg, plain: msg.replace(/\\/g, '') };
      }
      const partsLatex = eqnState.result.items.map((item) => {
        const val = !eqnState.sdDecimal && item.exactLatex ? item.exactLatex : item.decimalLatex;
        return `${item.label}=${val}`;
      });
      const partsPlain = eqnState.result.items.map((item) => {
        const val = !eqnState.sdDecimal && item.exactPlain ? item.exactPlain : item.decimalPlain;
        return `${item.label}=${val}`;
      });
      return { latex: partsLatex.join(',\\; '), plain: partsPlain.join(', ') };
    }
    if (!evalResult) return { latex: '', plain: '' };
    if (evalResult.multiOutputs && evalResult.multiOutputs.length > 0) {
      return {
        latex: evalResult.multiOutputs.map((m) => `${m.label}=${m.latex}`).join(',\\; '),
        plain: evalResult.multiOutputs.map((m) => `${m.label}=${m.plain}`).join(', '),
      };
    }
    if (engShift !== 0) {
      const engFmt = formatDecimalOutput(evalResult.decimalValue, setup.numberFormat, engShift);
      return engFmt;
    }
    if (displayMode === 'mixed' && evalResult.mixedLatex && evalResult.mixedPlain) {
      return { latex: evalResult.mixedLatex, plain: evalResult.mixedPlain };
    }
    if (displayMode === 'exact' && evalResult.exactLatex && evalResult.exactPlain) {
      return { latex: evalResult.exactLatex, plain: evalResult.exactPlain };
    }
    return { latex: evalResult.decimalLatex, plain: evalResult.decimalPlain };
  }, [displayMode, engShift, eqnState, evalResult, mode, promptFlow, setup.numberFormat]);

  const handleCopyMath = useCallback(
    async (custom?: { exprLatex: string; exprPlain?: string; resultLatex: string; resultPlain: string }) => {
      try {
        let payload;
        if (custom) {
          payload = buildMathClipboardPayload({
            mode: copyMode,
            expressionLatex: custom.exprLatex,
            expressionPlain: custom.exprPlain,
            resultLatex: custom.resultLatex,
            resultPlain: custom.resultPlain,
          });
        } else {
          const active = getActiveResultDisplay();
          const expr =
            promptFlow?.latex ||
            (mode === 'EQN' ? '' : lastEvalLatex || readCurrentLatex());
          if (!active.latex && !expr) {
            setCopyFeedback('Nothing to copy yet');
            setTimeout(() => setCopyFeedback(null), 1800);
            return;
          }
          payload = buildMathClipboardPayload({
            mode: active.latex ? copyMode : 'result',
            expressionLatex: expr,
            resultLatex: active.latex || expr,
            resultPlain: active.plain || latexToPlainFallback(expr),
          });
        }
        await writeMathToClipboard(payload);
        setCopyFeedback('Copied MathML (Ctrl+V in OneNote)');
        setTimeout(() => setCopyFeedback(null), 2200);
      } catch {
        setCopyFeedback('Clipboard permission blocked');
        setTimeout(() => setCopyFeedback(null), 2200);
      }
    },
    [copyMode, getActiveResultDisplay, lastEvalLatex, mode, promptFlow, readCurrentLatex],
  );

  const runEvaluate = useCallback(
    (forceDecimal = false) => {
      const current = readCurrentLatex();
      if (!current.trim()) return;
      try {
        setErrorState(null);
        const statSnapshot =
          mode === 'STAT'
            ? { type: statState.type, freqEnabled: setup.statFreq, rows: statState.rows }
            : undefined;
        const { result, assignedVars } = evaluateExpression(current, {
          setup,
          memory,
          stat: statSnapshot,
          forceDecimal,
        });
        const nextMode = forceDecimal ? 'decimal' : result.defaultDisplay;
        setEvalResult(result);
        setLastEvalLatex(current);
        setDisplayMode(nextMode);
        setEngShift(0);
        setJustEvaluated(true);
        setHistoryIndex(0);

        setMemory((prev) => ({
          ...prev,
          ...(assignedVars ?? {}),
          Ans: { decimal: result.decimalValue, exact: result.exactValue },
        }));

        pushHistory(current, result, nextMode, mode);
      } catch (err) {
        if (isCasioError(err)) {
          setErrorState({ kind: err.kind, detail: err.detail });
        } else {
          setErrorState({ kind: 'Syntax ERROR', detail: err instanceof Error ? err.message : 'Invalid input' });
        }
      }
    },
    [memory, mode, pushHistory, readCurrentLatex, setup, statState.rows, statState.type],
  );

  const startCalcOrSolve = useCallback(
    (kind: 'CALC' | 'SOLVE') => {
      const current = readCurrentLatex();
      if (!current.trim()) {
        setErrorState({ kind: 'Syntax ERROR', detail: 'Enter expression first' });
        return;
      }
      try {
        const ast = parseCasioLatex(current, { allowEquation: kind === 'SOLVE' });
        const vars = extractVariables(ast);
        if (kind === 'SOLVE' && !vars.includes('X')) {
          throw new CasioError('Variable ERROR', 'SOLVE requires variable X');
        }
        if (kind === 'CALC' && vars.length === 0) {
          runEvaluate(false);
          return;
        }
        // Order variables: for SOLVE, non-X vars first, then X last
        const orderedVars =
          kind === 'SOLVE' ? [...vars.filter((v) => v !== 'X'), 'X' as VarName] : vars;
        const firstVar = orderedVars[0];
        setPromptFlow({
          kind,
          latex: current,
          vars: orderedVars,
          stepIndex: 0,
          values: {},
          inputBuffer: '',
        });
        setStatusNotice(`${firstVar}? (current: ${formatDecimalOutput(memory[firstVar].decimal, setup.numberFormat).plain})`);
        setErrorState(null);
      } catch (err) {
        setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: 'Syntax ERROR' });
      }
    },
    [memory, readCurrentLatex, runEvaluate, setup.numberFormat],
  );

  const commitPromptStep = useCallback(
    (flow: PromptFlow) => {
      const currentVar = flow.vars[flow.stepIndex];
      let valForVar: StoredValue = memory[currentVar];
      if (flow.inputBuffer.trim() !== '') {
        try {
          const evaluated = evaluateExpression(flow.inputBuffer, { setup, memory });
          valForVar = {
            decimal: evaluated.result.decimalValue,
            exact: evaluated.result.exactValue,
          };
        } catch (err) {
          setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: 'Syntax ERROR' });
          return;
        }
      }

      const nextValues = { ...flow.values, [currentVar]: valForVar };
      setMemory((prev) => ({ ...prev, [currentVar]: valForVar }));

      const nextIndex = flow.stepIndex + 1;
      if (nextIndex < flow.vars.length) {
        const nextVar = flow.vars[nextIndex];
        setPromptFlow({
          ...flow,
          stepIndex: nextIndex,
          values: nextValues,
          inputBuffer: '',
        });
        setStatusNotice(`${nextVar}? (current: ${formatDecimalOutput(memory[nextVar].decimal, setup.numberFormat).plain})`);
        return;
      }

      // Final step: evaluate CALC or execute SOLVE
      if (flow.kind === 'CALC') {
        try {
          const { result } = evaluateExpression(flow.latex, {
            setup,
            memory: { ...memory, ...nextValues },
            overrides: nextValues,
          });
          setEvalResult(result);
          setLastEvalLatex(flow.latex);
          setDisplayMode(result.defaultDisplay);
          setMemory((prev) => ({
            ...prev,
            ...nextValues,
            Ans: { decimal: result.decimalValue, exact: result.exactValue },
          }));
          setPromptFlow({
            ...flow,
            values: nextValues,
            inputBuffer: '',
            result: { kind: 'CALC', evalResult: result },
          });
          setStatusNotice(null);
          pushHistory(flow.latex, result, result.defaultDisplay, 'COMP');
        } catch (err) {
          setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: 'Math ERROR' });
        }
      } else {
        try {
          const guess = nextValues.X?.decimal ?? memory.X.decimal;
          const solved = solveEquation(flow.latex, guess, setup, { ...memory, ...nextValues }, nextValues, 'X');
          const rootFmt = formatDecimalOutput(solved.root, setup.numberFormat);
          const resFmt = formatDecimalOutput(solved.residual, setup.numberFormat);
          const rootStored: StoredValue = { decimal: solved.root, exact: null };
          setMemory((prev) => ({
            ...prev,
            ...nextValues,
            X: rootStored,
            Ans: rootStored,
          }));
          setPromptFlow({
            ...flow,
            values: nextValues,
            inputBuffer: '',
            result: {
              kind: 'SOLVE',
              rootLatex: rootFmt.latex,
              rootPlain: rootFmt.plain,
              residualLatex: resFmt.latex,
              residualPlain: resFmt.plain,
              rootDecimal: solved.root,
            },
          });
          setStatusNotice(null);
        } catch (err) {
          setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: "Can't Solve" });
        }
      }
    },
    [memory, pushHistory, setup],
  );

  const selectCalcMode = useCallback((target: CalcMode) => {
    setMode(target);
    setOverlay(null);
    setMemoryOverlayOpen(false);
    setErrorState(null);
    setPromptFlow(null);
    setEvalResult(null);
    setStatusNotice(null);
    if (target === 'STAT') {
      setStatState((prev) => ({ ...prev, screen: 'type' }));
    } else if (target === 'EQN') {
      setEqnState((prev) => ({ ...prev, screen: 'type', result: null, sdDecimal: false }));
    } else if (target === 'TABLE') {
      setTableState((prev) => ({ ...prev, screen: 'expr', rows: [] }));
    }
  }, []);

  const selectStatType = useCallback((type: StatType) => {
    setStatState((prev) => ({
      ...prev,
      screen: 'data',
      type,
      activeRow: 0,
      activeCol: 'x',
    }));
    setOverlay(null);
  }, []);

  const selectEqnType = useCallback((type: EqnType) => {
    setEqnState({
      screen: 'coeff',
      type,
      coeffs: makeDefaultEqnCoeffs(type),
      activeRow: 0,
      activeCol: 0,
      result: null,
      sdDecimal: false,
    });
    setOverlay(null);
  }, []);

  const runEqnSolve = useCallback(
    (stateOverride?: EqnState) => {
      const s = stateOverride ?? eqnState;
      try {
        let result: EqnSolveResult;
        if (s.type === 1 || s.type === 2) {
          result = solveLinearSystem(s.coeffs, setup.numberFormat);
        } else if (s.type === 3) {
          const row = s.coeffs[0];
          result = solveQuadratic(row[0], row[1], row[2], setup.numberFormat);
        } else {
          const row = s.coeffs[0];
          result = solveCubic(row[0], row[1], row[2], row[3], setup.numberFormat);
        }
        setEqnState((prev) => ({ ...prev, screen: 'result', result }));
        setErrorState(null);
      } catch (err) {
        setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: 'Math ERROR' });
      }
    },
    [eqnState, setup.numberFormat],
  );

  const runTableGenerate = useCallback(
    (override?: Partial<TableState>) => {
      const t = { ...tableState, ...override };
      try {
        const rows = generateFunctionTable(t.fnLatex, t.start, t.end, t.step, setup, memory);
        setTableState({ ...t, screen: 'result', rows });
        setErrorState(null);
      } catch (err) {
        setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: 'Syntax ERROR' });
      }
    },
    [memory, setup, tableState],
  );

  const performClear = useCallback(
    (target: 1 | 2 | 3) => {
      if (target === 1 || target === 3) {
        setSetup(createDefaultSetup());
      }
      if (target === 2 || target === 3) {
        setMemory(createDefaultMemory());
      }
      if (target === 3) {
        setFieldContent('');
        setEvalResult(null);
        setLastEvalLatex('');
        setJustEvaluated(false);
        setPromptFlow(null);
        setHistory([]);
        setHistoryIndex(null);
      }
      setOverlay(null);
      showNotice(target === 1 ? 'Setup Cleared' : target === 2 ? 'Memory Cleared' : 'All Reset');
    },
    [setFieldContent, showNotice],
  );

  const handleOverlayDigit = useCallback(
    (digit: number): boolean => {
      if (!overlay) return false;
      if (overlay.kind === 'MODE') {
        if (digit === 1) selectCalcMode('COMP');
        else if (digit === 3) selectCalcMode('STAT');
        else if (digit === 5) selectCalcMode('EQN');
        else if (digit === 7) selectCalcMode('TABLE');
        else if (digit === 2 || digit === 4 || digit === 6 || digit === 8) {
          showNotice('Coming soon in future update (v1 supports COMP, STAT, EQN, TABLE)');
        }
        return true;
      }
      if (overlay.kind === 'SETUP') {
        if (overlay.sub === 'Fix') {
          if (digit >= 0 && digit <= 9) {
            setSetup((s) => ({ ...s, numberFormat: { type: 'Fix', digits: digit } }));
            setOverlay(null);
          }
          return true;
        }
        if (overlay.sub === 'Sci') {
          if (digit >= 0 && digit <= 9) {
            const sig = digit === 0 ? 10 : digit;
            setSetup((s) => ({ ...s, numberFormat: { type: 'Sci', digits: sig } }));
            setOverlay(null);
          }
          return true;
        }
        if (overlay.sub === 'Norm') {
          if (digit === 1 || digit === 2) {
            setSetup((s) => ({ ...s, numberFormat: { type: 'Norm', variant: digit } }));
            setOverlay(null);
          }
          return true;
        }
        if (overlay.sub === 'Frac') {
          if (digit === 1) {
            setSetup((s) => ({ ...s, fractionFormat: 'ab/c' }));
            setOverlay(null);
          } else if (digit === 2) {
            setSetup((s) => ({ ...s, fractionFormat: 'd/c' }));
            setOverlay(null);
          }
          return true;
        }
        if (overlay.sub === 'StatFreq') {
          if (digit === 1) {
            setSetup((s) => ({ ...s, statFreq: true }));
            setOverlay(null);
          } else if (digit === 2) {
            setSetup((s) => ({ ...s, statFreq: false }));
            setOverlay(null);
          }
          return true;
        }
        if (overlay.page === 1) {
          if (digit === 1) {
            setSetup((s) => ({ ...s, ioMode: 'MthIO' }));
            setOverlay(null);
          } else if (digit === 2) {
            setSetup((s) => ({ ...s, ioMode: 'LineIO' }));
            setOverlay(null);
          } else if (digit === 3) {
            setSetup((s) => ({ ...s, angleUnit: 'Deg' }));
            setOverlay(null);
          } else if (digit === 4) {
            setSetup((s) => ({ ...s, angleUnit: 'Rad' }));
            setOverlay(null);
          } else if (digit === 5) {
            setSetup((s) => ({ ...s, angleUnit: 'Gra' }));
            setOverlay(null);
          } else if (digit === 6) {
            setOverlay({ kind: 'SETUP', page: 1, sub: 'Fix' });
          } else if (digit === 7) {
            setOverlay({ kind: 'SETUP', page: 1, sub: 'Sci' });
          } else if (digit === 8) {
            setOverlay({ kind: 'SETUP', page: 1, sub: 'Norm' });
          }
          return true;
        }
        // Page 2
        if (digit === 1) setOverlay({ kind: 'SETUP', page: 2, sub: 'Frac' });
        else if (digit === 3) setOverlay({ kind: 'SETUP', page: 2, sub: 'StatFreq' });
        return true;
      }
      if (overlay.kind === 'DRG') {
        if (digit === 1 || digit === 2 || digit === 3) {
          const suffix = digit === 1 ? '^{\\circ}' : digit === 2 ? '^{\\mathrm{r}}' : '^{\\mathrm{g}}';
          setOverlay(null);
          applyKeyLatex(suffix, justEvaluated ? 'chainAns' : 'insert');
        }
        return true;
      }
      if (overlay.kind === 'CLR') {
        if (digit === 1 || digit === 2 || digit === 3) {
          setOverlay({ kind: 'CLR', confirmTarget: digit });
        }
        return true;
      }
      if (overlay.kind === 'STAT_MENU') {
        if (!overlay.sub) {
          if (digit === 1) {
            setStatState((s) => ({ ...s, screen: 'type' }));
            setOverlay(null);
          } else if (digit === 2) {
            setStatState((s) => ({ ...s, screen: 'data' }));
            setOverlay(null);
          } else if (digit === 3) setOverlay({ kind: 'STAT_MENU', sub: 'Sum' });
          else if (digit === 4) setOverlay({ kind: 'STAT_MENU', sub: 'Var' });
          else if (digit === 5) setOverlay({ kind: 'STAT_MENU', sub: statState.type === 1 ? 'Distr' : 'Reg' });
          else if (digit === 6) setOverlay({ kind: 'STAT_MENU', sub: 'MinMax' });
          return true;
        }
        // Insert stat token from submenu!
        const insertStatToken = (tok: string) => {
          setStatState((s) => ({ ...s, screen: 'calc' }));
          setOverlay(null);
          insertIntoField(tok);
        };
        if (overlay.sub === 'Sum') {
          if (digit === 1) insertStatToken('\\Sigma x^{2}');
          else if (digit === 2) insertStatToken('\\Sigma x');
          else if (digit === 3 && statState.type !== 1) insertStatToken('\\Sigma y^{2}');
          else if (digit === 4 && statState.type !== 1) insertStatToken('\\Sigma y');
          else if (digit === 5 && statState.type !== 1) insertStatToken('\\Sigma xy');
          return true;
        }
        if (overlay.sub === 'Var') {
          if (digit === 1) insertStatToken('n');
          else if (digit === 2) insertStatToken('\\bar{x}');
          else if (digit === 3) insertStatToken('\\sigma_{x}');
          else if (digit === 4) insertStatToken('s_{x}');
          else if (digit === 5 && statState.type !== 1) insertStatToken('\\bar{y}');
          else if (digit === 6 && statState.type !== 1) insertStatToken('\\sigma_{y}');
          else if (digit === 7 && statState.type !== 1) insertStatToken('s_{y}');
          return true;
        }
        if (overlay.sub === 'Distr') {
          if (digit === 1) insertStatToken('P(\\placeholder{})');
          else if (digit === 2) insertStatToken('Q(\\placeholder{})');
          else if (digit === 3) insertStatToken('R(\\placeholder{})');
          else if (digit === 4) insertStatToken('\\triangleright t');
          return true;
        }
        if (overlay.sub === 'Reg') {
          if (digit === 1) insertStatToken('\\mathrm{RegA}');
          else if (digit === 2) insertStatToken('\\mathrm{RegB}');
          else if (digit === 3) insertStatToken(statState.type === 3 ? '\\mathrm{RegC}' : 'r');
          else if (digit === 4) insertStatToken('\\hat{x}');
          else if (digit === 5) insertStatToken('\\hat{y}');
          return true;
        }
        if (overlay.sub === 'MinMax') {
          if (digit === 1) insertStatToken('\\mathrm{minX}');
          else if (digit === 2) insertStatToken('\\mathrm{maxX}');
          else if (digit === 3 && statState.type === 1) insertStatToken('\\mathrm{Q}_1');
          else if (digit === 4 && statState.type === 1) insertStatToken('\\mathrm{Med}');
          else if (digit === 5 && statState.type === 1) insertStatToken('\\mathrm{Q}_3');
          return true;
        }
      }
      return false;
    },
    [applyKeyLatex, insertIntoField, justEvaluated, overlay, selectCalcMode, showNotice, statState.type],
  );

  const toggleMemoryOverlay = useCallback(() => {
    if (stoPending || rclPending) {
      setStoPending(false);
      setRclPending(false);
      setMemoryOverlayOpen(false);
      return;
    }
    setMemoryOverlayOpen((o) => !o);
  }, [rclPending, stoPending]);

  const closeMemoryOverlay = useCallback(() => {
    setMemoryOverlayOpen(false);
    setStoPending(false);
    setRclPending(false);
  }, []);

  const handleStoreVariable = useCallback(
    (varName: VarName) => {
      try {
        const current = readCurrentLatex();
        let toStore: StoredValue;
        if (evalResult && justEvaluated && current === lastEvalLatex) {
          toStore = { decimal: evalResult.decimalValue, exact: evalResult.exactValue };
        } else if (current.trim()) {
          const { result } = evaluateExpression(current, { setup, memory });
          toStore = { decimal: result.decimalValue, exact: result.exactValue };
          setEvalResult(result);
          setLastEvalLatex(current);
          setDisplayMode(result.defaultDisplay);
          setJustEvaluated(true);
        } else {
          toStore = memory.Ans;
        }
        setMemory((prev) => ({ ...prev, [varName]: toStore, Ans: toStore }));
        showNotice(`Stored → ${varName}`);
      } catch (err) {
        setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: 'Math ERROR' });
      }
      setMemoryOverlayOpen(false);
      clearModifiers();
    },
    [clearModifiers, evalResult, justEvaluated, lastEvalLatex, memory, readCurrentLatex, setup, showNotice],
  );

  const handleRecallVariable = useCallback(
    (varName: VarName) => {
      const stored = memory[varName];
      const fmt = formatDecimalOutput(stored.decimal, setup.numberFormat);
      const exactTxt = stored.exact ? evalResultFromStored(stored, setup) : null;
      const preview = exactTxt?.exactLatex ?? fmt.latex;
      if (justEvaluated || readCurrentLatex().trim() === '') {
        setFieldContent(varName);
        setEvalResult(
          exactTxt ?? {
            exactLatex: null,
            mixedLatex: null,
            exactPlain: null,
            mixedPlain: null,
            decimalLatex: fmt.latex,
            decimalPlain: fmt.plain,
            lineLatex: fmt.latex,
            decimalValue: stored.decimal,
            exactValue: stored.exact,
            defaultDisplay: 'decimal',
          },
        );
        setDisplayMode(exactTxt?.exactLatex ? 'exact' : 'decimal');
        setJustEvaluated(true);
        setHistoryIndex(null);
      } else {
        insertIntoField(varName);
      }
      showNotice(`${varName} = ${latexToPlainFallback(preview)}`);
      setMemoryOverlayOpen(false);
      clearModifiers();
    },
    [clearModifiers, insertIntoField, justEvaluated, memory, readCurrentLatex, setFieldContent, setup, showNotice],
  );

  const wakeUp = useCallback(() => {
    setPoweredOff(false);
    clearModifiers();
    setMemoryOverlayOpen(false);
    setOverlay(null);
    setErrorState(null);
    setPromptFlow(null);
    setStatusNotice(null);
    editorRef.current?.focus();
  }, [clearModifiers]);

  const pressKey = useCallback(
    (keyId: CasioKeyId) => {
      setStatusNotice(null);

      // Powered Off sleep state: only ON wakes
      if (poweredOff) {
        if (keyId === 'ON') {
          wakeUp();
        }
        return;
      }

      // Error screen handling: AC cancels, arrows/DEL jump back to edit
      if (errorState) {
        if (keyId === 'AC' || keyId === 'ON' || keyId === 'LEFT' || keyId === 'RIGHT' || keyId === 'DEL') {
          setErrorState(null);
          editorRef.current?.focus();
        }
        return;
      }

      // Modifier keys
      if (keyId === 'SHIFT') {
        setShift((s) => !s);
        setAlpha(false);
        return;
      }
      if (keyId === 'ALPHA') {
        setAlpha((a) => !a);
        setShift(false);
        return;
      }
      if (keyId === 'ON') {
        clearModifiers();
        setMemoryOverlayOpen(false);
        setOverlay(null);
        setPromptFlow(null);
        setFieldContent('');
        clearStaleResult();
        editorRef.current?.focus();
        return;
      }
      if (keyId === 'MODE') {
        setMemoryOverlayOpen(false);
        if (shift) {
          setOverlay({ kind: 'SETUP', page: 1 });
        } else {
          setOverlay((o) => (o?.kind === 'MODE' ? null : { kind: 'MODE' }));
        }
        clearModifiers();
        return;
      }

      if (keyId === 'AC') {
        if (shift) {
          clearModifiers();
          setMemoryOverlayOpen(false);
          setOverlay(null);
          setPromptFlow(null);
          setErrorState(null);
          try {
            window.close();
          } catch {
            // Browser tab / Android ignores window.close(); enter sleep state cleanly
          }
          setPoweredOff(true);
          return;
        }
        if (stoPending || rclPending || memoryOverlayOpen) {
          clearModifiers();
          setMemoryOverlayOpen(false);
          return;
        }
        clearModifiers();
        if (overlay) {
          setOverlay(null);
          return;
        }
        if (promptFlow) {
          setPromptFlow(null);
          return;
        }
        if (mode === 'STAT' && statState.screen === 'data') {
          setStatState((s) => ({ ...s, screen: 'calc' }));
          setFieldContent('');
          clearStaleResult();
          return;
        }
        if (mode === 'EQN' && eqnState.screen === 'result') {
          setEqnState((s) => ({ ...s, screen: 'coeff', result: null }));
          return;
        }
        if (mode === 'TABLE' && tableState.screen !== 'expr') {
          setTableState((t) => ({ ...t, screen: 'expr' }));
          return;
        }
        setFieldContent('');
        clearStaleResult();
        editorRef.current?.focus();
        return;
      }

      if (memoryOverlayOpen) {
        setMemoryOverlayOpen(false);
      }

      // Overlay menu navigation
      if (overlay) {
        if (overlay.kind === 'SETUP' && (keyId === 'DOWN' || keyId === 'UP')) {
          setOverlay({ kind: 'SETUP', page: overlay.page === 1 ? 2 : 1 });
          return;
        }
        if (overlay.kind === 'CLR' && overlay.confirmTarget && keyId === 'EQ') {
          performClear(overlay.confirmTarget);
          return;
        }
        if (/^[0-9]$/.test(keyId)) {
          handleOverlayDigit(Number.parseInt(keyId, 10));
          clearModifiers();
          return;
        }
      }

      // STO / RCL variable capture
      const varMap: Partial<Record<CasioKeyId, VarName>> = {
        NEG: 'A',
        DMS: 'B',
        HYP: 'C',
        SIN: 'D',
        COS: 'E',
        TAN: 'F',
        RPAREN: 'X',
        SD: 'Y',
        MPLUS: 'M',
      };
      if (stoPending && varMap[keyId]) {
        handleStoreVariable(varMap[keyId]!);
        return;
      }
      if (rclPending && varMap[keyId]) {
        handleRecallVariable(varMap[keyId]!);
        return;
      }

      // STAT type selection via keypad digits 1-8
      if (mode === 'STAT' && statState.screen === 'type' && /^[1-8]$/.test(keyId)) {
        selectStatType(Number.parseInt(keyId, 10) as StatType);
        clearModifiers();
        return;
      }

      // EQN type selection via keypad digits 1-4
      if (mode === 'EQN' && eqnState.screen === 'type' && /^[1-4]$/.test(keyId)) {
        selectEqnType(Number.parseInt(keyId, 10) as EqnType);
        clearModifiers();
        return;
      }

      // SHIFT + 1 in STAT mode -> STAT menu
      if (mode === 'STAT' && keyId === '1' && shift) {
        setOverlay({ kind: 'STAT_MENU' });
        clearModifiers();
        return;
      }

      // SHIFT + 9 -> CLR menu
      if (keyId === '9' && shift) {
        setOverlay({ kind: 'CLR' });
        clearModifiers();
        return;
      }

      // CALC / SOLVE prompt mode input
      if (promptFlow && !promptFlow.result) {
        if (keyId === 'EQ') {
          commitPromptStep(promptFlow);
          clearModifiers();
          return;
        }
        if (keyId === 'DEL') {
          setPromptFlow((pf) => (pf ? { ...pf, inputBuffer: pf.inputBuffer.slice(0, -1) } : null));
          clearModifiers();
          return;
        }
        const promptAppendMap: Partial<Record<CasioKeyId, string>> = {
          '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
          DOT: '.', NEG: '-', ADD: '+', SUB: '-', MUL: '*', DIV: '/', LPAREN: '(', RPAREN: ')',
          EXP10: shift ? '\\pi' : alpha ? 'e' : '\\times 10^{}',
        };
        if (promptAppendMap[keyId]) {
          setPromptFlow((pf) => (pf ? { ...pf, inputBuffer: `${pf.inputBuffer}${promptAppendMap[keyId]}` } : null));
          clearModifiers();
          return;
        }
      }

      // Repeat CALC/SOLVE on = or CALC when result is shown
      if (promptFlow?.result && (keyId === 'EQ' || keyId === 'CALC')) {
        startCalcOrSolve(promptFlow.kind);
        clearModifiers();
        return;
      }

      // STAT data grid keypad typing
      if (mode === 'STAT' && statState.screen === 'data') {
        const col = statState.activeCol;
        const rIdx = statState.activeRow;
        if (keyId === 'UP' || keyId === 'DOWN' || keyId === 'LEFT' || keyId === 'RIGHT' || keyId === 'EQ') {
          setStatState((prev) => {
            const cols: Array<'x' | 'y' | 'freq'> =
              prev.type === 1
                ? setup.statFreq
                  ? ['x', 'freq']
                  : ['x']
                : setup.statFreq
                  ? ['x', 'y', 'freq']
                  : ['x', 'y'];
            let nextRow = prev.activeRow;
            let nextCol = prev.activeCol;
            const colIdx = cols.indexOf(prev.activeCol);
            if (keyId === 'UP') nextRow = Math.max(0, nextRow - 1);
            if (keyId === 'DOWN' || keyId === 'EQ') nextRow += 1;
            if (keyId === 'LEFT') nextCol = cols[Math.max(0, colIdx - 1)];
            if (keyId === 'RIGHT') nextCol = cols[Math.min(cols.length - 1, colIdx + 1)];
            const rows = [...prev.rows];
            while (rows.length <= nextRow) rows.push({ x: '', y: '', freq: '1' });
            return { ...prev, rows, activeRow: nextRow, activeCol: nextCol };
          });
          clearModifiers();
          return;
        }
        if (keyId === 'DEL') {
          setStatState((prev) => {
            const rows = [...prev.rows];
            rows[rIdx] = { ...rows[rIdx], [col]: rows[rIdx][col].slice(0, -1) };
            return { ...prev, rows };
          });
          clearModifiers();
          return;
        }
        const numChar = keyIdToPlainChar(keyId);
        if (numChar) {
          setStatState((prev) => {
            const rows = [...prev.rows];
            rows[rIdx] = { ...rows[rIdx], [col]: `${rows[rIdx][col]}${numChar}` };
            return { ...prev, rows };
          });
          clearModifiers();
          return;
        }
      }

      // EQN coefficient grid keypad typing
      if (mode === 'EQN' && eqnState.screen === 'coeff') {
        if (keyId === 'UP' || keyId === 'DOWN' || keyId === 'LEFT' || keyId === 'RIGHT' || keyId === 'EQ') {
          const rowsCount = eqnState.coeffs.length;
          const colsCount = eqnState.coeffs[0].length;
          if (keyId === 'EQ') {
            let nextC = eqnState.activeCol + 1;
            let nextR = eqnState.activeRow;
            if (nextC >= colsCount) {
              nextC = 0;
              nextR += 1;
            }
            if (nextR >= rowsCount) {
              runEqnSolve();
              clearModifiers();
              return;
            }
            setEqnState((s) => ({ ...s, activeRow: nextR, activeCol: nextC }));
          } else {
            setEqnState((s) => ({
              ...s,
              activeRow:
                keyId === 'UP'
                  ? Math.max(0, s.activeRow - 1)
                  : keyId === 'DOWN'
                    ? Math.min(rowsCount - 1, s.activeRow + 1)
                    : s.activeRow,
              activeCol:
                keyId === 'LEFT'
                  ? Math.max(0, s.activeCol - 1)
                  : keyId === 'RIGHT'
                    ? Math.min(colsCount - 1, s.activeCol + 1)
                    : s.activeCol,
            }));
          }
          clearModifiers();
          return;
        }
        if (keyId === 'DEL') {
          setEqnState((s) => {
            const coeffs = s.coeffs.map((r) => [...r]);
            coeffs[s.activeRow][s.activeCol] = coeffs[s.activeRow][s.activeCol].slice(0, -1);
            return { ...s, coeffs };
          });
          clearModifiers();
          return;
        }
        const numChar = keyIdToPlainChar(keyId);
        if (numChar) {
          setEqnState((s) => {
            const coeffs = s.coeffs.map((r) => [...r]);
            coeffs[s.activeRow][s.activeCol] = `${coeffs[s.activeRow][s.activeCol]}${numChar}`;
            return { ...s, coeffs };
          });
          clearModifiers();
          return;
        }
      }

      // EQN result S<=>D toggle
      if (mode === 'EQN' && eqnState.screen === 'result' && keyId === 'SD') {
        setEqnState((s) => ({ ...s, sdDecimal: !s.sdDecimal }));
        clearModifiers();
        return;
      }

      // TABLE mode screens
      if (mode === 'TABLE') {
        if (tableState.screen === 'expr' && keyId === 'EQ') {
          const fnLatex = readCurrentLatex();
          try {
            parseCasioLatex(fnLatex);
            setTableState((t) => ({ ...t, fnLatex, screen: 'range', activeRangeField: 'start' }));
            setErrorState(null);
          } catch (err) {
            setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: 'Syntax ERROR' });
          }
          clearModifiers();
          return;
        }
        if (tableState.screen === 'range') {
          const f = tableState.activeRangeField;
          if (keyId === 'EQ' || keyId === 'DOWN') {
            if (f === 'start') setTableState((t) => ({ ...t, activeRangeField: 'end' }));
            else if (f === 'end') setTableState((t) => ({ ...t, activeRangeField: 'step' }));
            else runTableGenerate();
            clearModifiers();
            return;
          }
          if (keyId === 'UP') {
            if (f === 'step') setTableState((t) => ({ ...t, activeRangeField: 'end' }));
            else if (f === 'end') setTableState((t) => ({ ...t, activeRangeField: 'start' }));
            clearModifiers();
            return;
          }
          if (keyId === 'DEL') {
            setTableState((t) => ({ ...t, [f]: t[f].slice(0, -1) }));
            clearModifiers();
            return;
          }
          const numChar = keyIdToPlainChar(keyId);
          if (numChar) {
            setTableState((t) => ({ ...t, [f]: `${t[f]}${numChar}` }));
            clearModifiers();
            return;
          }
        }
        if (tableState.screen === 'result' && keyId === 'SD') {
          setTableState((t) => ({ ...t, sdDecimal: !t.sdDecimal }));
          clearModifiers();
          return;
        }
      }

      // COMP / STAT calc standard keypad actions
      if (keyId === 'LEFT' || keyId === 'RIGHT' || keyId === 'UP' || keyId === 'DOWN') {
        const dirMap = { LEFT: 'left', RIGHT: 'right', UP: 'up', DOWN: 'down' } as const;
        if (
          (keyId === 'UP' || keyId === 'DOWN') &&
          (mode === 'COMP' || (mode === 'STAT' && statState.screen === 'calc')) &&
          (justEvaluated || readCurrentLatex().trim() === '') &&
          history.length > 0
        ) {
          if (keyId === 'UP') {
            const nextIdx = historyIndex === null ? 0 : Math.min(historyIndex + 1, history.length - 1);
            loadHistoryEntryAtIndex(nextIdx);
          } else {
            const nextIdx = historyIndex !== null ? Math.max(historyIndex - 1, 0) : 0;
            loadHistoryEntryAtIndex(nextIdx);
          }
        } else if (justEvaluated && keyId === 'LEFT') {
          clearStaleResult();
          editorRef.current?.moveToEnd?.();
        } else if (justEvaluated && keyId === 'RIGHT') {
          clearStaleResult();
          editorRef.current?.moveToStart?.();
        } else {
          editorRef.current?.moveCursor?.(dirMap[keyId]);
        }
        clearModifiers();
        return;
      }

      if (keyId === 'DEL') {
        if (justEvaluated) {
          clearStaleResult();
        }
        if (editorRef.current) {
          editorRef.current.deleteBackward();
        } else {
          setExprLatex((prev) => prev.slice(0, -1));
        }
        clearModifiers();
        return;
      }

      if (keyId === 'RCL') {
        setMemoryOverlayOpen(false);
        if (shift) {
          setStoPending((prev) => !prev);
          setRclPending(false);
        } else {
          setRclPending((prev) => !prev);
          setStoPending(false);
        }
        setShift(false);
        setAlpha(false);
        return;
      }

      if (keyId === 'SD') {
        if (alpha) {
          applyKeyLatex('Y', justEvaluated ? 'replace' : 'insert');
          clearModifiers();
          return;
        }
        if (shift) {
          const nextFrac = setup.fractionFormat === 'd/c' ? 'ab/c' : 'd/c';
          setSetup((s) => ({ ...s, fractionFormat: nextFrac }));
          if (evalResult) {
            if (nextFrac === 'ab/c' && evalResult.mixedLatex) setDisplayMode('mixed');
            else if (evalResult.exactLatex) setDisplayMode('exact');
          }
          clearModifiers();
          return;
        }
        if (evalResult) {
          setEngShift(0);
          setDisplayMode((prev) => {
            if (prev === 'decimal') {
              if (setup.fractionFormat === 'ab/c' && evalResult.mixedLatex) return 'mixed';
              if (evalResult.exactLatex) return 'exact';
              return 'decimal';
            }
            return 'decimal';
          });
        }
        clearModifiers();
        return;
      }

      if (keyId === 'ENG') {
        if (evalResult) {
          setDisplayMode('decimal');
          setEngShift((e) => (shift ? e - 1 : e + 1));
        }
        clearModifiers();
        return;
      }

      if (keyId === 'MPLUS' && !alpha) {
        try {
          const current = readCurrentLatex();
          let delta: Decimal;
          if (evalResult && justEvaluated && current === lastEvalLatex) {
            delta = evalResult.decimalValue;
          } else if (current.trim()) {
            const { result } = evaluateExpression(current, { setup, memory });
            delta = result.decimalValue;
            setEvalResult(result);
            setLastEvalLatex(current);
            setDisplayMode(result.defaultDisplay);
            setJustEvaluated(true);
          } else {
            delta = memory.Ans.decimal;
          }
          const nextM = shift ? memory.M.decimal.minus(delta) : memory.M.decimal.plus(delta);
          setMemory((prev) => ({ ...prev, M: { decimal: nextM, exact: null } }));
          showNotice(shift ? 'M− updated' : 'M+ updated');
        } catch (err) {
          setErrorState(isCasioError(err) ? { kind: err.kind, detail: err.detail } : { kind: 'Math ERROR' });
        }
        clearModifiers();
        return;
      }

      if (keyId === 'CALC') {
        if (alpha) {
          applyKeyLatex('=', justEvaluated ? 'replace' : 'insert');
          clearModifiers();
          return;
        }
        startCalcOrSolve(shift ? 'SOLVE' : 'CALC');
        clearModifiers();
        return;
      }

      if (keyId === 'HYP' && !shift && !alpha) {
        setHyp((h) => !h);
        return;
      }

      if (keyId === 'ANS' && shift && !alpha) {
        setOverlay({ kind: 'DRG' });
        clearModifiers();
        return;
      }

      if (keyId === 'EQ') {
        const forceDec = shift;
        clearModifiers();
        runEvaluate(forceDec);
        return;
      }

      // Alpha variable insertion
      if (alpha && varMap[keyId]) {
        applyKeyLatex(varMap[keyId]!, justEvaluated ? 'replace' : 'insert');
        clearModifiers();
        return;
      }

      // Template & token insertions with authentic post-evaluation justEvaluated transitions
      const insertionBehavior: 'insert' | 'replace' | 'chainAns' = justEvaluated
        ? isBinaryContinueKey(keyId, shift, alpha)
          ? 'chainAns'
          : 'replace'
        : 'insert';

      switch (keyId) {
        case '0':
          applyKeyLatex(shift ? '\\operatorname{Rnd}(' : '0', insertionBehavior);
          break;
        case '1':
        case '2':
        case '3':
        case '4':
        case '5':
        case '6':
        case '7':
        case '8':
        case '9':
          applyKeyLatex(keyId, insertionBehavior);
          break;
        case 'DOT':
          if (shift) applyKeyLatex('\\mathrm{Ran\\#}', insertionBehavior);
          else if (alpha) applyKeyLatex('\\operatorname{RanInt\\#}(\\placeholder{},\\placeholder{})', insertionBehavior);
          else applyKeyLatex('.', insertionBehavior);
          break;
        case 'EXP10':
          if (shift) applyKeyLatex('\\pi', insertionBehavior);
          else if (alpha) applyKeyLatex('e', insertionBehavior);
          else applyKeyLatex('\\times 10^{\\placeholder{}}', justEvaluated ? 'replace' : 'insert');
          break;
        case 'ANS':
          applyKeyLatex('\\Ans', insertionBehavior);
          break;
        case 'ADD':
          applyKeyLatex(shift ? '\\operatorname{Pol}(\\placeholder{},\\placeholder{})' : '+', insertionBehavior);
          break;
        case 'SUB':
          applyKeyLatex(shift ? '\\operatorname{Rec}(\\placeholder{},\\placeholder{})' : '-', insertionBehavior);
          break;
        case 'MUL':
          applyKeyLatex(shift ? '\\mathbf{P}' : '\\times ', insertionBehavior);
          break;
        case 'DIV':
          applyKeyLatex(shift ? '\\mathbf{C}' : '\\div ', insertionBehavior);
          break;
        case 'LPAREN':
          applyKeyLatex(shift ? '\\%' : '(', insertionBehavior);
          break;
        case 'RPAREN':
          applyKeyLatex(shift ? ',' : ')', insertionBehavior);
          break;
        case 'FRAC':
          applyKeyLatex(
            shift ? '\\placeholder{}\\,\\frac{\\placeholder{}}{\\placeholder{}}' : '\\frac{\\placeholder{}}{\\placeholder{}}',
            insertionBehavior,
          );
          break;
        case 'SQRT':
          applyKeyLatex(
            shift ? '\\sqrt[3]{\\placeholder{}}' : '\\sqrt{\\placeholder{}}',
            insertionBehavior,
          );
          break;
        case 'SQR':
          applyKeyLatex(shift ? '^{3}' : '^{2}', insertionBehavior);
          break;
        case 'POW':
          applyKeyLatex(
            shift ? '\\sqrt[\\placeholder{}]{\\placeholder{}}' : '^{\\placeholder{}}',
            insertionBehavior,
          );
          break;
        case 'INV':
          applyKeyLatex(shift ? '!' : '^{-1}', insertionBehavior);
          break;
        case 'LOG':
          applyKeyLatex(shift ? '10^{\\placeholder{}}' : '\\log(', insertionBehavior);
          break;
        case 'LN':
          applyKeyLatex(shift ? 'e^{\\placeholder{}}' : '\\ln(', insertionBehavior);
          break;
        case 'LOG_BASE':
          applyKeyLatex(
            shift
              ? '\\sum_{X=\\placeholder{}}^{\\placeholder{}}(\\placeholder{})'
              : '\\log_{\\placeholder{}}(\\placeholder{})',
            insertionBehavior,
          );
          break;
        case 'INTEGRAL':
          if (alpha) applyKeyLatex(':', 'insert');
          else if (shift) applyKeyLatex('\\frac{d}{dX}(\\placeholder{})|_{X=\\placeholder{}}', insertionBehavior);
          else applyKeyLatex('\\int_{\\placeholder{}}^{\\placeholder{}}(\\placeholder{})\\,dX', insertionBehavior);
          break;
        case 'NEG':
          applyKeyLatex('-', insertionBehavior);
          break;
        case 'DMS':
          applyKeyLatex('^{\\circ}', insertionBehavior);
          break;
        case 'HYP':
          if (shift) applyKeyLatex('\\left|\\placeholder{}\\right|', insertionBehavior);
          break;
        case 'SIN':
          applyKeyLatex(
            hyp ? (shift ? '\\arsinh(' : '\\sinh(') : shift ? '\\sin^{-1}(' : '\\sin(',
            insertionBehavior,
          );
          break;
        case 'COS':
          applyKeyLatex(
            hyp ? (shift ? '\\arcosh(' : '\\cosh(') : shift ? '\\cos^{-1}(' : '\\cos(',
            insertionBehavior,
          );
          break;
        case 'TAN':
          applyKeyLatex(
            hyp ? (shift ? '\\artanh(' : '\\tanh(') : shift ? '\\tan^{-1}(' : '\\tan(',
            insertionBehavior,
          );
          break;
        case 'MPLUS':
          applyKeyLatex('M', insertionBehavior);
          break;
      }

      clearModifiers();
    },
    [
      alpha,
      applyKeyLatex,
      clearModifiers,
      clearStaleResult,
      commitPromptStep,
      eqnState,
      errorState,
      evalResult,
      handleOverlayDigit,
      handleRecallVariable,
      handleStoreVariable,
      history,
      historyIndex,
      hyp,
      justEvaluated,
      lastEvalLatex,
      loadHistoryEntryAtIndex,
      memory,
      memoryOverlayOpen,
      mode,
      overlay,
      performClear,
      poweredOff,
      promptFlow,
      rclPending,
      readCurrentLatex,
      runEqnSolve,
      runEvaluate,
      runTableGenerate,
      selectEqnType,
      selectStatType,
      setFieldContent,
      setup,
      shift,
      showNotice,
      startCalcOrSolve,
      statState.screen,
      stoPending,
      tableState.activeRangeField,
      tableState.screen,
      wakeUp,
    ],
  );

  const reinsertHistoryEntry = useCallback(
    (entry: HistoryEntry, target: 'expression' | 'result') => {
      setHistoryOpen(false);
      setErrorState(null);
      if (mode !== 'COMP') setMode('COMP');
      const val = target === 'expression' ? entry.expressionLatex : entry.resultLatex;
      setFieldContent(val);
      clearStaleResult();
      editorRef.current?.focus();
    },
    [clearStaleResult, mode, setFieldContent],
  );

  const cycleThemeMode = useCallback(() => {
    setThemeMode((m) => (m === 'auto' ? 'light' : m === 'light' ? 'dark' : 'auto'));
  }, []);

  const cycleSkin = useCallback(() => {
    setSkin((s) => (s === 'liquid' ? 'solid' : s === 'solid' ? 'classic' : 'liquid'));
  }, []);

  return {
    mode,
    setup,
    setSetup,
    memory,
    history,
    clearHistory: () => {
      setHistory([]);
      setHistoryIndex(null);
    },
    exprLatex,
    setExprLatex,
    onUserFieldEdit,
    evalResult,
    displayMode,
    engShift,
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
    themeMode,
    resolvedTheme,
    cycleThemeMode,
    skin,
    cycleSkin,
    showHints,
    toggleHints: () => setShowHints((h) => !h),
    copyMode,
    toggleCopyMode: () => setCopyMode((m) => (m === 'equation' ? 'result' : 'equation')),
    compact,
    toggleCompact: () => setCompact((c) => !c),
    historyOpen,
    setHistoryOpen,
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
    reinsertHistoryEntry,
    commitPromptStep,
  };
}

function keyIdToPlainChar(keyId: CasioKeyId): string | null {
  if (/^[0-9]$/.test(keyId)) return keyId;
  if (keyId === 'DOT') return '.';
  if (keyId === 'NEG' || keyId === 'SUB') return '-';
  return null;
}

function isBinaryContinueKey(keyId: CasioKeyId, shift: boolean, alpha: boolean): boolean {
  if (alpha) return false;
  if (shift) {
    return keyId === 'MUL' || keyId === 'DIV' || keyId === 'SQR' || keyId === 'INV' || keyId === 'LPAREN';
  }
  return (
    keyId === 'ADD' ||
    keyId === 'SUB' ||
    keyId === 'MUL' ||
    keyId === 'DIV' ||
    keyId === 'SQR' ||
    keyId === 'POW' ||
    keyId === 'INV' ||
    keyId === 'DMS'
  );
}

function evalResultFromStored(stored: StoredValue, setup: SetupState): EvalResult | null {
  if (!stored.exact) return null;
  try {
    const fmt = formatDecimalOutput(stored.decimal, setup.numberFormat);
    return {
      exactLatex: stored.exact.kind === 'surd' ? stored.exact.value.toLatex(setup.fractionFormat === 'ab/c') : null,
      mixedLatex: null,
      exactPlain: stored.exact.kind === 'surd' ? stored.exact.value.toPlainString(setup.fractionFormat === 'ab/c') : null,
      mixedPlain: null,
      decimalLatex: fmt.latex,
      decimalPlain: fmt.plain,
      lineLatex: fmt.latex,
      decimalValue: stored.decimal,
      exactValue: stored.exact,
      defaultDisplay: 'exact',
    };
  } catch {
    return null;
  }
}
