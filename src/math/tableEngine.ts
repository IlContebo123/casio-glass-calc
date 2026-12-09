import Decimal from 'decimal.js';
import { CasioError } from './errors';
import { parseCasioLatex } from './casioParser';
import { EvalContext, evaluateAst, formatDecimalOutput } from './evaluator';
import type { MemoryState, SetupState } from './types';

export interface TableRowResult {
  index: number;
  x: Decimal;
  xLatex: string;
  xPlain: string;
  exactLatex: string | null;
  exactPlain: string | null;
  decimalLatex: string;
  decimalPlain: string;
  error: string | null;
}

export function generateFunctionTable(
  fnLatex: string,
  startRaw: string,
  endRaw: string,
  stepRaw: string,
  setup: SetupState,
  memory: MemoryState,
): TableRowResult[] {
  let start: Decimal;
  let end: Decimal;
  let step: Decimal;
  try {
    start = new Decimal(startRaw.trim() || '1');
    end = new Decimal(endRaw.trim() || '5');
    step = new Decimal(stepRaw.trim() || '1');
  } catch {
    throw new CasioError('Syntax ERROR', 'Invalid Start/End/Step number');
  }

  if (step.isZero()) {
    throw new CasioError('Argument ERROR', 'Step cannot be 0');
  }
  if (step.isPositive() && end.lt(start)) {
    throw new CasioError('Argument ERROR', 'End must be ≥ Start for positive Step');
  }
  if (step.isNegative() && end.gt(start)) {
    throw new CasioError('Argument ERROR', 'End must be ≤ Start for negative Step');
  }

  const count = end.minus(start).div(step).floor().toNumber() + 1;
  if (!Number.isFinite(count) || count < 1 || count > 100) {
    throw new CasioError('Argument ERROR', 'Table exceeds maximum 100 rows');
  }

  const ast = parseCasioLatex(fnLatex, { allowEquation: false });
  const rows: TableRowResult[] = [];

  for (let i = 0; i < count; i++) {
    const x = start.plus(step.mul(i));
    const xFmt = formatDecimalOutput(x, setup.numberFormat);
    const ctx: EvalContext = {
      setup,
      memory,
      overrides: { X: { decimal: x, exact: null } },
    };
    try {
      const res = evaluateAst(ast, ctx);
      rows.push({
        index: i + 1,
        x,
        xLatex: xFmt.latex,
        xPlain: xFmt.plain,
        exactLatex: res.defaultDisplay === 'mixed' && res.mixedLatex ? res.mixedLatex : res.exactLatex,
        exactPlain: res.defaultDisplay === 'mixed' && res.mixedPlain ? res.mixedPlain : res.exactPlain,
        decimalLatex: res.decimalLatex,
        decimalPlain: res.decimalPlain,
        error: null,
      });
    } catch (err) {
      rows.push({
        index: i + 1,
        x,
        xLatex: xFmt.latex,
        xPlain: xFmt.plain,
        exactLatex: null,
        exactPlain: null,
        decimalLatex: '\\text{ERROR}',
        decimalPlain: 'ERROR',
        error: err instanceof CasioError ? err.kind : 'Math ERROR',
      });
    }
  }

  return rows;
}
