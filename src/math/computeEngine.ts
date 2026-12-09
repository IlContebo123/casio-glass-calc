import { ComputeEngine, isFunction, isNumber, isSymbol } from '@cortex-js/compute-engine';
import type { ExpressionInput } from '@cortex-js/compute-engine';
import type { CasioNode } from './casioParser';
import { BigRational } from './rational';
import { ExactValue, SurdSum, exactFromRational } from './surd';
import type { AngleUnit } from './types';

let sharedEngine: ComputeEngine | null = null;

/**
 * Explicit standalone ComputeEngine singleton (never tied to MathfieldElement.expression).
 */
export function getComputeEngine(): ComputeEngine {
  if (!sharedEngine) {
    sharedEngine = new ComputeEngine();
    sharedEngine.precision = 40;
  }
  return sharedEngine;
}

/**
 * Convert a parsed Casio AST into a canonical MathJSON expression for symbolic inspection
 * or simplification via @cortex-js/compute-engine.
 */
export function casioNodeToMathJson(node: CasioNode, angleUnit: AngleUnit): ExpressionInput | null {
  switch (node.type) {
    case 'number': {
      const r = BigRational.fromDecimalString(node.raw);
      if (r.isInteger()) {
        const n = Number(r.num);
        return Number.isSafeInteger(n) ? n : { num: node.raw };
      }
      return ['Rational', Number(r.num), Number(r.den)];
    }
    case 'const':
      if (node.name === 'pi') return 'Pi';
      if (node.name === 'e') return 'ExponentialE';
      return null;
    case 'var':
      return node.name;
    case 'mixed': {
      const w = casioNodeToMathJson(node.whole, angleUnit);
      const n = casioNodeToMathJson(node.num, angleUnit);
      const d = casioNodeToMathJson(node.den, angleUnit);
      if (!w || !n || !d) return null;
      return ['Add', w, ['Divide', n, d]];
    }
    case 'unary': {
      const a = casioNodeToMathJson(node.arg, angleUnit);
      if (!a) return null;
      return node.op === '-' ? ['Negate', a] : a;
    }
    case 'binary': {
      const l = casioNodeToMathJson(node.left, angleUnit);
      const r = casioNodeToMathJson(node.right, angleUnit);
      if (!l || !r) return null;
      switch (node.op) {
        case '+':
          return ['Add', l, r];
        case '-':
          return ['Subtract', l, r];
        case '*':
        case 'impMul':
          return ['Multiply', l, r];
        case '/':
          return ['Divide', l, r];
        case 'pow':
          return ['Power', l, r];
        default:
          return null;
      }
    }
    case 'root': {
      const idx = casioNodeToMathJson(node.index, angleUnit);
      const arg = casioNodeToMathJson(node.arg, angleUnit);
      if (!idx || !arg) return null;
      return ['Root', arg, idx];
    }
    case 'call': {
      const a = casioNodeToMathJson(node.arg, angleUnit);
      if (!a) return null;
      if (node.fn === 'sqrt') return ['Sqrt', a];
      if (node.fn === 'abs') return ['Abs', a];
      if (node.fn === 'ln') return ['Ln', a];
      if (node.fn === 'log10') return ['Log', a];
      if (angleUnit === 'Rad') {
        if (node.fn === 'sin') return ['Sin', a];
        if (node.fn === 'cos') return ['Cos', a];
        if (node.fn === 'tan') return ['Tan', a];
      }
      return null;
    }
    default:
      return null;
  }
}

/**
 * Uses the standalone ComputeEngine to simplify rational/pi expressions as a deterministic fallback
 * when direct algebraic propagation returned null.
 */
export function simplifyExactWithComputeEngine(
  node: CasioNode,
  angleUnit: AngleUnit,
): ExactValue | null {
  const mj = casioNodeToMathJson(node, angleUnit);
  if (!mj) return null;
  try {
    const ce = getComputeEngine();
    const boxed = ce.box(mj).simplify();
    if (!boxed.isValid) return null;

    if (isNumber(boxed)) {
      const nv = boxed.numericValue;
      if (typeof nv === 'number' && Number.isInteger(nv) && Number.isSafeInteger(nv)) {
        return exactFromRational(BigRational.fromInt(nv));
      }
      if (typeof nv === 'object' && nv !== null && 're' in nv && 'im' in nv && nv.im === 0) {
        const re = nv.re;
        if (Number.isInteger(re) && Number.isSafeInteger(re)) {
          return exactFromRational(BigRational.fromInt(re));
        }
      }
    }
    if (isSymbol(boxed) && boxed.symbol === 'Pi') {
      return { kind: 'piMultiple', coeff: SurdSum.ONE };
    }
    if (isFunction(boxed) && boxed.operator === 'Rational' && boxed.ops.length === 2) {
      const [numExpr, denExpr] = boxed.ops;
      if (isNumber(numExpr) && isNumber(denExpr)) {
        const n = Number(numExpr.re);
        const d = Number(denExpr.re);
        if (Number.isSafeInteger(n) && Number.isSafeInteger(d) && d !== 0) {
          return exactFromRational(new BigRational(BigInt(n), BigInt(d)));
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}
