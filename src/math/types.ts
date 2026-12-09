import type Decimal from 'decimal.js';
import type { ExactValue } from './surd';
import type { CasioErrorKind } from './errors';

export type CalcMode = 'COMP' | 'STAT' | 'EQN' | 'TABLE';
export type AngleUnit = 'Deg' | 'Rad' | 'Gra';
export type IoMode = 'MthIO' | 'LineIO';
export type FractionFormat = 'd/c' | 'ab/c';

export type NumberFormat =
  | { type: 'Norm'; variant: 1 | 2 }
  | { type: 'Fix'; digits: number }
  | { type: 'Sci'; digits: number };

export interface SetupState {
  ioMode: IoMode;
  angleUnit: AngleUnit;
  numberFormat: NumberFormat;
  fractionFormat: FractionFormat;
  statFreq: boolean;
}

export type VarName = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'X' | 'Y' | 'M';

export const VAR_NAMES: readonly VarName[] = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];

export interface StoredValue {
  decimal: Decimal;
  exact: ExactValue | null;
}

export type MemoryState = Record<VarName | 'Ans', StoredValue>;

export type StatType =
  | 1 // 1-VAR
  | 2 // A + BX
  | 3 // _ + CX^2
  | 4 // ln X
  | 5 // e^X
  | 6 // A * B^X
  | 7 // A * X^B
  | 8; // 1 / X

export interface StatRow {
  x: string;
  y: string;
  freq: string;
}

export interface StatSnapshot {
  type: StatType;
  freqEnabled: boolean;
  rows: StatRow[];
}

export type EqnType =
  | 1 // anX + bnY = cn
  | 2 // anX + bnY + cnZ = dn
  | 3 // aX^2 + bX + c = 0
  | 4; // aX^3 + bX^2 + cX + d = 0

export interface EvalResult {
  /** Exact improper fraction / surd / pi multiple LaTeX, or null if irrational/transcendental */
  exactLatex: string | null;
  /** Exact mixed fraction LaTeX (a b/c) if applicable, else null */
  mixedLatex: string | null;
  /** Exact plain text fallback */
  exactPlain: string | null;
  /** Exact mixed plain text fallback */
  mixedPlain: string | null;
  /** Decimal representation in LaTeX (respecting Norm/Fix/Sci/ENG) */
  decimalLatex: string;
  /** Decimal representation in plain text */
  decimalPlain: string;
  /** LineIO exact/decimal string */
  lineLatex: string;
  /** Full 40-digit Decimal numeric value */
  decimalValue: Decimal;
  /** Preserved ExactValue when exact, for chaining via Ans or STO */
  exactValue: ExactValue | null;
  /** Which view to show initially */
  defaultDisplay: 'exact' | 'mixed' | 'decimal';
  /** Secondary multi-output pairs, e.g. Pol(x,y) -> r, theta */
  multiOutputs?: Array<{ label: string; latex: string; plain: string; decimal: Decimal }>;
}

export interface HistoryEntry {
  id: string;
  mode: CalcMode;
  expressionLatex: string;
  expressionPlain: string;
  resultLatex: string;
  resultPlain: string;
  decimalLatex: string;
  decimalPlain: string;
  exactLatex: string | null;
  exactPlain: string | null;
  mixedLatex?: string | null;
  mixedPlain?: string | null;
  decimalValue?: string;
  defaultDisplay?: 'exact' | 'mixed' | 'decimal';
  timestamp: number;
}

export interface CasioErrorState {
  kind: CasioErrorKind;
  detail?: string;
}
