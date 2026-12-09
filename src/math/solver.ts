import Decimal from 'decimal.js';
import { CasioError } from './errors';
import { extractVariables, parseCasioLatex } from './casioParser';
import { EvalContext, evaluateDecimalOnly } from './evaluator';
import type { MemoryState, SetupState, StoredValue, VarName } from './types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export interface SolveResult {
  root: Decimal;
  residual: Decimal; // L - R
}

export function solveEquation(
  input: string,
  initialGuess: Decimal,
  setup: SetupState,
  memory: MemoryState,
  overrides: Partial<Record<VarName, StoredValue>> = {},
  solveFor: VarName = 'X',
): SolveResult {
  const ast = parseCasioLatex(input, { allowEquation: true });
  const vars = extractVariables(ast);
  if (!vars.includes(solveFor)) {
    throw new CasioError('Variable ERROR', `Expression must contain ${solveFor}`);
  }

  const lhsAst = ast.type === 'equation' ? ast.left : ast;
  const rhsAst = ast.type === 'equation' ? ast.right : null;

  const evalSides = (xVal: Decimal): { l: Decimal; r: Decimal; diff: Decimal } => {
    const ctx: EvalContext = {
      setup,
      memory,
      overrides: {
        ...overrides,
        [solveFor]: { decimal: xVal, exact: null },
      },
    };
    const l = evaluateDecimalOnly(lhsAst, ctx);
    const r = rhsAst ? evaluateDecimalOnly(rhsAst, ctx) : new Decimal(0);
    return { l, r, diff: l.minus(r) };
  };

  const safeDiff = (xVal: Decimal): Decimal | null => {
    try {
      const { diff } = evalSides(xVal);
      return diff.isFinite() ? diff : null;
    } catch {
      return null;
    }
  };

  const verifyRoot = (xVal: Decimal): SolveResult | null => {
    try {
      const { l, r, diff } = evalSides(xVal);
      if (!diff.isFinite()) return null;
      const scale = Decimal.max(1, l.abs(), r.abs());
      if (diff.abs().lte(scale.mul('1e-10'))) {
        const cleanRoot = xVal.abs().lt('1e-26') ? new Decimal(0) : xVal;
        const cleanRes = diff.abs().lt('1e-20') ? new Decimal(0) : diff;
        return { root: cleanRoot, residual: cleanRes };
      }
      return null;
    } catch {
      return null;
    }
  };

  // Phase 1: Damped Newton-Raphson from initial guess
  const tryNewton = (start: Decimal): Decimal | null => {
    let x = start;
    for (let iter = 0; iter < 64; iter++) {
      const fx = safeDiff(x);
      if (!fx) return null;
      if (fx.abs().lt('1e-26')) return x;

      const h = Decimal.max(x.abs(), 1).mul('1e-12');
      const fPlus = safeDiff(x.plus(h));
      const fMinus = safeDiff(x.minus(h));
      if (!fPlus || !fMinus) break;

      const df = fPlus.minus(fMinus).div(h.mul(2));
      if (df.abs().lt('1e-24')) break;

      const step = fx.div(df);
      // Backtracking line search
      let alpha = new Decimal(1);
      let nextX = x.minus(step);
      let accepted = false;
      for (let bt = 0; bt < 12; bt++) {
        nextX = x.minus(step.mul(alpha));
        const fNext = safeDiff(nextX);
        if (fNext && fNext.abs().lte(fx.abs().mul('1.05'))) {
          accepted = true;
          break;
        }
        alpha = alpha.div(2);
      }
      if (!accepted) break;
      x = nextX;
      if (step.mul(alpha).abs().lte(Decimal.max(x.abs(), 1).mul('1e-24'))) {
        return x;
      }
    }
    return x;
  };

  const newtonCand = tryNewton(initialGuess);
  if (newtonCand) {
    const verified = verifyRoot(newtonCand);
    if (verified) return verified;
  }

  // Phase 2: Bracket search around initial guess and standard domain grids -> Bisection/Secant + Newton polish
  const probes: Decimal[] = [initialGuess];
  const stepFactors = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 1000];
  for (const s of stepFactors) {
    probes.push(initialGuess.plus(s));
    probes.push(initialGuess.minus(s));
  }
  for (let x = -50; x <= 50; x += 1) {
    probes.push(new Decimal(x));
  }
  // Positive domain probes for log/sqrt equations
  for (const x of [1e-6, 1e-4, 1e-2, 0.05, 0.1, 0.2, 0.5, 1.5, 2.5, 3.5]) {
    probes.push(new Decimal(x));
  }

  const uniqueProbes = [...new Map(probes.map((p) => [p.toString(), p])).values()].sort((a, b) => a.cmp(b));

  let prevX: Decimal | null = null;
  let prevF: Decimal | null = null;
  let bestX: Decimal | null = null;
  let bestAbsF: Decimal | null = null;

  for (const px of uniqueProbes) {
    const fx = safeDiff(px);
    if (!fx) {
      prevX = null;
      prevF = null;
      continue;
    }
    if (fx.abs().lt('1e-20')) {
      const v = verifyRoot(px);
      if (v) return v;
    }
    if (!bestAbsF || fx.abs().lt(bestAbsF)) {
      bestAbsF = fx.abs();
      bestX = px;
    }
    if (prevX !== null && prevF !== null && prevF.mul(fx).lte(0)) {
      // Found bracket [prevX, px] -> bisection + secant polish
      let a = prevX;
      let b = px;
      let fa = prevF;
      let fb = fx;
      for (let k = 0; k < 100; k++) {
        const mid = a.plus(b).div(2);
        const fm = safeDiff(mid);
        if (!fm) break;
        if (fm.abs().lt('1e-28') || b.minus(a).abs().lt(Decimal.max(mid.abs(), 1).mul('1e-26'))) {
          const v = verifyRoot(mid);
          if (v) return v;
          break;
        }
        if (fa.mul(fm).lte(0)) {
          b = mid;
          fb = fm;
        } else {
          a = mid;
          fa = fm;
        }
        void fb;
      }
      const midEnd = a.plus(b).div(2);
      const polished = tryNewton(midEnd) ?? midEnd;
      const v = verifyRoot(polished);
      if (v) return v;
    }
    prevX = px;
    prevF = fx;
  }

  // Last try: Newton from lowest-residual point (catches even-multiplicity tangent roots like (x-3)^2 = 0)
  if (bestX) {
    const tangentCand = tryNewton(bestX);
    if (tangentCand) {
      const v = verifyRoot(tangentCand);
      if (v) return v;
    }
  }

  throw new CasioError("Can't Solve", 'No root found near guess');
}
