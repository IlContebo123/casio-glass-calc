import Decimal from 'decimal.js';
import { CasioError } from './errors';
import { BigRational } from './rational';
import {
  ExactValue,
  SurdSum,
  addExact,
  divExact,
  exactFromInt,
  exactFromRational,
  exactNthRoot,
  exactValueToDecimal,
  exactValueToLatex,
  exactValueToPlain,
  isCasioExactDisplayable,
  mulExact,
  negExact,
  subExact,
} from './surd';
import {
  decimalInverseTrig,
  decimalTrig,
  exactInverseTrig,
  exactTrig,
  fromRadiansDecimal,
  getPiDecimal,
  toRadiansDecimal,
} from './trigExact';
import { CasioNode, parseCasioLatex } from './casioParser';
import { simplifyExactWithComputeEngine } from './computeEngine';
import type { EvalResult, MemoryState, NumberFormat, SetupState, StatSnapshot, StoredValue, VarName } from './types';
import { computeStatMetrics, evalStatEstimator, evalStatSymbol } from './statEngine';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export interface EvalContext {
  setup: SetupState;
  memory: MemoryState;
  overrides?: Partial<Record<VarName, StoredValue>>;
  stat?: StatSnapshot;
  forceDecimal?: boolean;
  engShift?: number;
  allowEquation?: boolean;
  rng?: () => number;
}

const DEFAULT_SETUP: SetupState = {
  ioMode: 'MthIO',
  angleUnit: 'Deg',
  numberFormat: { type: 'Norm', variant: 1 },
  fractionFormat: 'd/c',
  statFreq: false,
};

export function createDefaultMemory(): MemoryState {
  const zero = (): StoredValue => ({ decimal: new Decimal(0), exact: exactFromInt(0) });
  return {
    A: zero(),
    B: zero(),
    C: zero(),
    D: zero(),
    E: zero(),
    F: zero(),
    X: zero(),
    Y: zero(),
    M: zero(),
    Ans: zero(),
  };
}

export function createDefaultSetup(): SetupState {
  return { ...DEFAULT_SETUP, numberFormat: { ...DEFAULT_SETUP.numberFormat } };
}

function cleanDecimalNoise(value: Decimal): Decimal {
  if (!value.isFinite()) {
    throw new CasioError('Math ERROR', 'Result out of range');
  }
  if (value.isZero()) return new Decimal(0);
  // Snap sub-epsilon numerical noise (< 1e-28) to exact 0
  if (value.abs().lt('1e-28')) return new Decimal(0);
  // Check if value is within 1e-24 of a clean 15-digit value (e.g. 2.999999999999999999999999999)
  const rounded20 = new Decimal(value.toSignificantDigits(20));
  if (value.sub(rounded20).abs().lte(rounded20.abs().mul('1e-24').plus('1e-28'))) {
    const rounded14 = new Decimal(value.toSignificantDigits(14));
    if (value.sub(rounded14).abs().lte(rounded14.abs().mul('1e-20').plus('1e-24'))) {
      return rounded14;
    }
    return rounded20;
  }
  return value;
}

function formatSciParts(mantissaDigits: string, exp: number, isNeg: boolean): { latex: string; plain: string } {
  const cleanedMantissa = mantissaDigits.includes('.')
    ? mantissaDigits.replace(/\.?0+$/, '')
    : mantissaDigits;
  const sign = isNeg ? '-' : '';
  return {
    latex: `${sign}${cleanedMantissa}\\times 10^{${exp}}`,
    plain: `${sign}${cleanedMantissa}×10^${exp}`,
  };
}

export function formatDecimalOutput(
  rawValue: Decimal,
  format: NumberFormat,
  engShift = 0,
): { latex: string; plain: string } {
  const val = cleanDecimalNoise(rawValue);

  if (val.isZero()) {
    if (format.type === 'Fix') {
      const zeroStr = format.digits === 0 ? '0' : `0.${'0'.repeat(format.digits)}`;
      return { latex: zeroStr, plain: zeroStr };
    }
    if (format.type === 'Sci') {
      const m = format.digits <= 1 ? '0' : `0.${'0'.repeat(format.digits - 1)}`;
      return { latex: `${m}\\times 10^{0}`, plain: `${m}×10^0` };
    }
    if (engShift !== 0) {
      return { latex: `0\\times 10^{${engShift * 3}}`, plain: `0×10^${engShift * 3}` };
    }
    return { latex: '0', plain: '0' };
  }

  const isNeg = val.isNegative();
  const absVal = val.abs();

  // Engineering exponent shift (ENG / SHIFT ENG)
  if (engShift !== 0) {
    const exp10 = absVal.e; // floor(log10(absVal))
    const baseEngExp = Math.floor(exp10 / 3) * 3;
    const targetExp = baseEngExp - engShift * 3;
    const scaled = absVal.div(new Decimal(10).pow(targetExp));
    const sigStr = new Decimal(scaled.toSignificantDigits(10)).toFixed();
    const cleaned = sigStr.includes('.') ? sigStr.replace(/\.?0+$/, '') : sigStr;
    const sign = isNeg ? '-' : '';
    return {
      latex: `${sign}${cleaned}\\times 10^{${targetExp}}`,
      plain: `${sign}${cleaned}×10^${targetExp}`,
    };
  }

  if (format.type === 'Fix') {
    const absRounded = new Decimal(absVal.toFixed(format.digits, Decimal.ROUND_HALF_UP));
    if (absRounded.gte('1e10')) {
      const sciStr = absRounded.toExponential(Math.min(9, Math.max(0, format.digits)), Decimal.ROUND_HALF_UP);
      const [m, e] = sciStr.split('e');
      return formatSciParts(m, Number.parseInt(e, 10), isNeg);
    }
    const fixed = absVal.toFixed(format.digits, Decimal.ROUND_HALF_UP);
    const out = isNeg && !/^0(\.0+)?$/.test(fixed) ? `-${fixed}` : fixed;
    return { latex: out, plain: out };
  }

  if (format.type === 'Sci') {
    const sig = Math.min(10, Math.max(1, format.digits));
    const expStr = absVal.toExponential(sig - 1, Decimal.ROUND_HALF_UP);
    const [mantissa, eStr] = expStr.split('e');
    const sign = isNeg ? '-' : '';
    const expNum = Number.parseInt(eStr, 10);
    return {
      latex: `${sign}${mantissa}\\times 10^{${expNum}}`,
      plain: `${sign}${mantissa}×10^${expNum}`,
    };
  }

  // Norm 1 (sci outside [10^-2, 10^10)) or Norm 2 (sci outside [10^-9, 10^10))
  const rounded10 = new Decimal(absVal.toSignificantDigits(10, Decimal.ROUND_HALF_UP));
  const minThreshold = format.variant === 1 ? new Decimal('0.01') : new Decimal('1e-9');
  if (rounded10.lt(minThreshold) || rounded10.gte('1e10')) {
    const expStr = rounded10.toExponential(9, Decimal.ROUND_HALF_UP);
    const [mantissa, eStr] = expStr.split('e');
    return formatSciParts(mantissa, Number.parseInt(eStr, 10), isNeg);
  }
  const fixedStr = rounded10.toFixed();
  const trimmed = fixedStr.includes('.') ? fixedStr.replace(/\.?0+$/, '') : fixedStr;
  const out = isNeg && trimmed !== '0' ? `-${trimmed}` : trimmed;
  return { latex: out, plain: out };
}

function roundForCasioRnd(value: Decimal, format: NumberFormat): Decimal {
  const clean = cleanDecimalNoise(value);
  if (clean.isZero()) return clean;
  if (format.type === 'Fix') {
    return new Decimal(clean.toFixed(format.digits, Decimal.ROUND_HALF_UP));
  }
  if (format.type === 'Sci') {
    const sig = Math.min(10, Math.max(1, format.digits));
    return new Decimal(clean.toSignificantDigits(sig, Decimal.ROUND_HALF_UP));
  }
  return new Decimal(clean.toSignificantDigits(10, Decimal.ROUND_HALF_UP));
}

function bigFactorial(n: number): bigint {
  if (n < 0 || !Number.isInteger(n)) throw new CasioError('Math ERROR', 'Factorial requires non-negative integer');
  if (n > 200) throw new CasioError('Math ERROR', 'Factorial overflow');
  let acc = 1n;
  for (let i = 2; i <= n; i++) acc *= BigInt(i);
  return acc;
}

function decimalFactorial(n: number): Decimal {
  if (n < 0 || !Number.isInteger(n)) throw new CasioError('Math ERROR', 'Factorial requires non-negative integer');
  if (n > 2000) throw new CasioError('Math ERROR', 'Factorial overflow');
  let acc = new Decimal(1);
  for (let i = 2; i <= n; i++) acc = acc.mul(i);
  return acc;
}

function exactCombinatorics(n: number, r: number, kind: 'nPr' | 'nCr'): BigRational {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new CasioError('Math ERROR', 'Invalid nPr/nCr arguments');
  }
  if (n > 5000) throw new CasioError('Math ERROR', 'Combinatorics overflow');
  if (kind === 'nPr') {
    let acc = 1n;
    for (let i = 0; i < r; i++) acc *= BigInt(n - i);
    return BigRational.fromInt(acc);
  }
  const k = Math.min(r, n - r);
  let num = 1n;
  let den = 1n;
  for (let i = 1; i <= k; i++) {
    num *= BigInt(n - k + i);
    den *= BigInt(i);
  }
  return new BigRational(num, den);
}

interface InternalEval {
  decimal: Decimal;
  exact: ExactValue | null;
  multiOutputs?: EvalResult['multiOutputs'];
  assignedVars?: Partial<Record<VarName, StoredValue>>;
}

function evalAst(node: CasioNode, ctx: EvalContext, localScope: Partial<Record<VarName, StoredValue>> = {}): InternalEval {
  const resolveVar = (name: VarName | 'Ans'): StoredValue => {
    if (name !== 'Ans') {
      if (localScope[name]) return localScope[name]!;
      if (ctx.overrides?.[name]) return ctx.overrides[name]!;
    }
    return ctx.memory[name];
  };

  switch (node.type) {
    case 'number': {
      const dec = new Decimal(node.raw);
      const rat = BigRational.fromDecimalString(node.raw);
      return { decimal: dec, exact: exactFromRational(rat) };
    }

    case 'const': {
      if (node.name === 'pi') {
        return { decimal: getPiDecimal(), exact: { kind: 'piMultiple', coeff: SurdSum.ONE } };
      }
      if (node.name === 'e') {
        return { decimal: new Decimal(1).exp(), exact: null };
      }
      const rand = ctx.rng ? ctx.rng() : Math.random();
      const dec = new Decimal(rand.toFixed(3));
      const rat = BigRational.fromDecimalString(dec.toString());
      return { decimal: dec, exact: exactFromRational(rat) };
    }

    case 'var': {
      const val = resolveVar(node.name);
      return { decimal: val.decimal, exact: val.exact };
    }

    case 'statSymbol': {
      if (!ctx.stat) throw new CasioError('Variable ERROR', 'No STAT data');
      const val = evalStatSymbol(ctx.stat, node.name);
      return { decimal: val, exact: null };
    }

    case 'mixed': {
      const w = evalAst(node.whole, ctx, localScope);
      const n = evalAst(node.num, ctx, localScope);
      const d = evalAst(node.den, ctx, localScope);
      if (d.decimal.isZero()) throw new CasioError('Math ERROR', 'Division by zero');
      const wRat = w.exact?.kind === 'surd' ? w.exact.value.asRational() : null;
      const nRat = n.exact?.kind === 'surd' ? n.exact.value.asRational() : null;
      const dRat = d.exact?.kind === 'surd' ? d.exact.value.asRational() : null;
      const fracDec = n.decimal.div(d.decimal);
      const dec = w.decimal.isNegative() ? w.decimal.sub(fracDec) : w.decimal.plus(fracDec);
      let exact: ExactValue | null = null;
      if (wRat && nRat && dRat) {
        const fracRat = nRat.div(dRat);
        const total = wRat.isNegative() ? wRat.sub(fracRat) : wRat.add(fracRat);
        exact = exactFromRational(total);
      }
      return { decimal: dec, exact };
    }

    case 'dms': {
      const dVal = evalAst(node.deg, ctx, localScope);
      const mVal = node.min ? evalAst(node.min, ctx, localScope) : { decimal: new Decimal(0), exact: exactFromInt(0) };
      const sVal = node.sec ? evalAst(node.sec, ctx, localScope) : { decimal: new Decimal(0), exact: exactFromInt(0) };
      const sign = dVal.decimal.isNegative() ? -1 : 1;
      const absDeg = dVal.decimal.abs().plus(mVal.decimal.div(60)).plus(sVal.decimal.div(3600));
      let dec = sign < 0 ? absDeg.neg() : absDeg;
      let exact: ExactValue | null = null;

      if (dVal.exact?.kind === 'surd' && mVal.exact?.kind === 'surd' && sVal.exact?.kind === 'surd') {
        const dr = dVal.exact.value.asRational();
        const mr = mVal.exact.value.asRational();
        const sr = sVal.exact.value.asRational();
        if (dr && mr && sr) {
          const base = dr.abs().add(mr.div(BigRational.fromInt(60))).add(sr.div(BigRational.fromInt(3600)));
          const signed = dr.isNegative() ? base.neg() : base;
          // If angle unit is Rad or Gra, explicit degree symbol converts degrees -> current angle unit
          if (ctx.setup.angleUnit === 'Deg') {
            exact = exactFromRational(signed);
          } else if (ctx.setup.angleUnit === 'Gra') {
            const grad = signed.mul(BigRational.fromInt(200)).div(BigRational.fromInt(180));
            exact = exactFromRational(grad);
            dec = grad.toDecimal();
          } else {
            const piCoeff = signed.div(BigRational.fromInt(180));
            exact = { kind: 'piMultiple', coeff: SurdSum.fromRational(piCoeff) };
            dec = piCoeff.toDecimal().mul(getPiDecimal());
          }
          return { decimal: dec, exact };
        }
      }

      if (ctx.setup.angleUnit === 'Gra') {
        dec = dec.mul(200).div(180);
      } else if (ctx.setup.angleUnit === 'Rad') {
        dec = dec.mul(getPiDecimal()).div(180);
      }
      return { decimal: dec, exact };
    }

    case 'angleCast': {
      const inner = evalAst(node.arg, ctx, localScope);
      const target = ctx.setup.angleUnit;
      if (node.from === target) return inner;

      if (node.from === 'Rad') {
        const factor = target === 'Deg' ? 180 : 200;
        const dec = inner.decimal.mul(factor).div(getPiDecimal());
        let exact: ExactValue | null = null;
        if (inner.exact?.kind === 'piMultiple') {
          exact = { kind: 'surd', value: inner.exact.coeff.scale(BigRational.fromInt(factor)) };
        }
        return { decimal: dec, exact };
      }

      // from === 'Gra'
      if (target === 'Deg') {
        const scaleRat = new BigRational(9n, 10n);
        const dec = inner.decimal.mul(9).div(10);
        const exact: ExactValue | null =
          inner.exact?.kind === 'surd' ? { kind: 'surd', value: inner.exact.value.scale(scaleRat) } : null;
        return { decimal: dec, exact };
      }
      // Gra -> Rad
      const dec = inner.decimal.mul(getPiDecimal()).div(200);
      let exact: ExactValue | null = null;
      if (inner.exact?.kind === 'surd') {
        exact = { kind: 'piMultiple', coeff: inner.exact.value.scale(new BigRational(1n, 200n)) };
      }
      return { decimal: dec, exact };
    }

    case 'unary': {
      const inner = evalAst(node.arg, ctx, localScope);
      if (node.op === '+') return inner;
      return {
        decimal: inner.decimal.neg(),
        exact: inner.exact ? negExact(inner.exact) : null,
      };
    }

    case 'postfix': {
      const inner = evalAst(node.arg, ctx, localScope);
      if (node.op === 'percent') {
        const hundred = exactFromInt(100);
        return {
          decimal: inner.decimal.div(100),
          exact: inner.exact ? divExact(inner.exact, hundred) : null,
        };
      }
      // Factorial
      const rat = inner.exact?.kind === 'surd' ? inner.exact.value.asRational() : null;
      if (rat) {
        if (!rat.isInteger() || rat.isNegative()) {
          throw new CasioError('Math ERROR', 'Factorial requires non-negative integer');
        }
        const n = Number(rat.num);
        if (n <= 200) {
          return {
            decimal: decimalFactorial(n),
            exact: exactFromRational(BigRational.fromInt(bigFactorial(n))),
          };
        }
        return { decimal: decimalFactorial(n), exact: null };
      }
      if (!inner.decimal.isInteger() || inner.decimal.isNegative()) {
        throw new CasioError('Math ERROR', 'Factorial requires non-negative integer');
      }
      const n = inner.decimal.toNumber();
      return { decimal: decimalFactorial(n), exact: null };
    }

    case 'binary': {
      const left = evalAst(node.left, ctx, localScope);
      const right = evalAst(node.right, ctx, localScope);

      switch (node.op) {
        case '+': {
          const dec = left.decimal.plus(right.decimal);
          const exact = left.exact && right.exact ? addExact(left.exact, right.exact) : null;
          return { decimal: dec, exact };
        }
        case '-': {
          const dec = left.decimal.minus(right.decimal);
          const exact = left.exact && right.exact ? subExact(left.exact, right.exact) : null;
          return { decimal: dec, exact };
        }
        case '*':
        case 'impMul': {
          const dec = left.decimal.mul(right.decimal);
          const exact = left.exact && right.exact ? mulExact(left.exact, right.exact) : null;
          return { decimal: dec, exact };
        }
        case '/': {
          if (right.decimal.isZero()) {
            throw new CasioError('Math ERROR', 'Division by zero');
          }
          const dec = left.decimal.div(right.decimal);
          const exact = left.exact && right.exact ? divExact(left.exact, right.exact) : null;
          return { decimal: dec, exact };
        }
        case 'nPr':
        case 'nCr': {
          const nRat = left.exact?.kind === 'surd' ? left.exact.value.asRational() : null;
          const rRat = right.exact?.kind === 'surd' ? right.exact.value.asRational() : null;
          const nVal = nRat && nRat.isInteger() ? Number(nRat.num) : left.decimal.isInteger() ? left.decimal.toNumber() : NaN;
          const rVal = rRat && rRat.isInteger() ? Number(rRat.num) : right.decimal.isInteger() ? right.decimal.toNumber() : NaN;
          const resRat = exactCombinatorics(nVal, rVal, node.op);
          return { decimal: resRat.toDecimal(), exact: exactFromRational(resRat) };
        }
        case 'pow': {
          if (left.decimal.isZero() && right.decimal.lte(0)) {
            throw new CasioError('Math ERROR', '0 to non-positive power');
          }
          // Check exact rational exponent
          const expRat = right.exact?.kind === 'surd' ? right.exact.value.asRational() : null;
          if (expRat && expRat.isInteger()) {
            const expInt = Number(expRat.num);
            if (Math.abs(expInt) > 10000) {
              throw new CasioError('Math ERROR', 'Exponent overflow');
            }
            const dec = left.decimal.pow(expInt);
            if (!dec.isFinite()) throw new CasioError('Math ERROR', 'Overflow');
            let exact: ExactValue | null = null;
            if (left.exact?.kind === 'surd') {
              const s = left.exact.value.powInt(expInt);
              exact = s ? { kind: 'surd', value: s } : null;
            } else if (left.exact?.kind === 'nthRadical') {
              if (expInt === left.exact.index) {
                const c = left.exact.coeff.powInt(expInt).mul(BigRational.fromInt(left.exact.radicand));
                exact = exactFromRational(c);
              }
            }
            return { decimal: dec, exact };
          }

          if (expRat && left.exact?.kind === 'surd') {
            const baseRat = left.exact.value.asRational();
            if (baseRat && expRat.den <= 12n && absSafeNum(expRat.num) <= 12) {
              const den = Number(expRat.den);
              const num = Number(expRat.num);
              if (baseRat.isNegative() && den % 2 === 0) {
                throw new CasioError('Math ERROR', 'Even root of negative base');
              }
              const root = exactNthRoot(baseRat, den);
              if (root) {
                if (num === 1) {
                  return { decimal: exactValueToDecimal(root), exact: root };
                }
                if (root.kind === 'surd') {
                  const powered = root.value.powInt(num);
                  if (powered) {
                    const ex: ExactValue = { kind: 'surd', value: powered };
                    return { decimal: exactValueToDecimal(ex), exact: ex };
                  }
                }
              }
            }
          }

          if (left.decimal.isNegative()) {
            // Check odd denominator rational exponent
            if (expRat && expRat.den % 2n === 1n) {
              const mag = left.decimal.abs().pow(right.decimal);
              const signed = expRat.num % 2n === 0n ? mag : mag.neg();
              return { decimal: signed, exact: null };
            }
            throw new CasioError('Math ERROR', 'Negative base to fractional exponent');
          }
          const dec = left.decimal.pow(right.decimal);
          if (!dec.isFinite()) throw new CasioError('Math ERROR', 'Overflow');
          return { decimal: dec, exact: null };
        }
      }
    }

    case 'root': {
      const idxEval = evalAst(node.index, ctx, localScope);
      const argEval = evalAst(node.arg, ctx, localScope);
      const idxRat = idxEval.exact?.kind === 'surd' ? idxEval.exact.value.asRational() : null;
      const idxInt = idxRat && idxRat.isInteger() ? Number(idxRat.num) : idxEval.decimal.isInteger() ? idxEval.decimal.toNumber() : NaN;
      if (!Number.isInteger(idxInt) || idxInt < 2 || idxInt > 1000) {
        throw new CasioError('Math ERROR', 'Invalid root index');
      }
      if (argEval.decimal.isNegative() && idxInt % 2 === 0) {
        throw new CasioError('Math ERROR', 'Even root of negative number');
      }
      if (argEval.exact?.kind === 'surd') {
        const rat = argEval.exact.value.asRational();
        if (rat) {
          const ex = exactNthRoot(rat, idxInt);
          if (ex) {
            return { decimal: exactValueToDecimal(ex), exact: ex };
          }
        } else if (idxInt === 2) {
          const sq = argEval.exact.value.sqrt();
          if (sq) return { decimal: sq.toDecimal(), exact: { kind: 'surd', value: sq } };
        }
      }
      if (argEval.decimal.isZero()) return { decimal: new Decimal(0), exact: exactFromInt(0) };
      const sign = argEval.decimal.isNegative() ? -1 : 1;
      const mag = argEval.decimal.abs().pow(new Decimal(1).div(idxInt));
      return { decimal: sign < 0 ? mag.neg() : mag, exact: null };
    }

    case 'logBase': {
      const baseEval = evalAst(node.base, ctx, localScope);
      const argEval = evalAst(node.arg, ctx, localScope);
      if (baseEval.decimal.lte(0) || baseEval.decimal.eq(1) || argEval.decimal.lte(0)) {
        throw new CasioError('Math ERROR', 'Logarithm domain error');
      }
      // Exact integer power check: log_b(b^k) = k
      if (baseEval.exact?.kind === 'surd' && argEval.exact?.kind === 'surd') {
        const bRat = baseEval.exact.value.asRational();
        const aRat = argEval.exact.value.asRational();
        if (bRat && aRat) {
          const exactLog = findExactRationalLog(bRat, aRat);
          if (exactLog) {
            return { decimal: exactLog.toDecimal(), exact: exactFromRational(exactLog) };
          }
        }
      }
      return {
        decimal: Decimal.ln(argEval.decimal).div(Decimal.ln(baseEval.decimal)),
        exact: null,
      };
    }

    case 'call': {
      const arg = evalAst(node.arg, ctx, localScope);
      const unit = ctx.setup.angleUnit;

      switch (node.fn) {
        case 'sqrt': {
          if (arg.decimal.isNegative()) throw new CasioError('Math ERROR', 'Square root of negative');
          if (arg.exact?.kind === 'surd') {
            const s = arg.exact.value.sqrt();
            if (s) return { decimal: s.toDecimal(), exact: { kind: 'surd', value: s } };
          }
          return { decimal: arg.decimal.sqrt(), exact: null };
        }
        case 'abs': {
          if (arg.exact?.kind === 'surd') {
            const s = arg.decimal.isNegative() ? arg.exact.value.neg() : arg.exact.value;
            return { decimal: arg.decimal.abs(), exact: { kind: 'surd', value: s } };
          }
          if (arg.exact?.kind === 'piMultiple') {
            const c = arg.decimal.isNegative() ? arg.exact.coeff.neg() : arg.exact.coeff;
            return { decimal: arg.decimal.abs(), exact: { kind: 'piMultiple', coeff: c } };
          }
          return { decimal: arg.decimal.abs(), exact: null };
        }
        case 'log10': {
          if (arg.decimal.lte(0)) throw new CasioError('Math ERROR', 'log domain error');
          if (arg.exact?.kind === 'surd') {
            const r = arg.exact.value.asRational();
            if (r) {
              const ex = findExactRationalLog(BigRational.fromInt(10), r);
              if (ex) return { decimal: ex.toDecimal(), exact: exactFromRational(ex) };
            }
          }
          return { decimal: Decimal.log10(arg.decimal), exact: null };
        }
        case 'ln': {
          if (arg.decimal.lte(0)) throw new CasioError('Math ERROR', 'ln domain error');
          if (arg.exact?.kind === 'surd' && arg.exact.value.equals(SurdSum.ONE)) {
            return { decimal: new Decimal(0), exact: exactFromInt(0) };
          }
          return { decimal: Decimal.ln(arg.decimal), exact: null };
        }
        case 'sin':
        case 'cos':
        case 'tan': {
          if (arg.exact) {
            const ex = exactTrig(node.fn, arg.exact, unit);
            if (ex) return { decimal: exactValueToDecimal(ex), exact: ex };
          }
          return { decimal: decimalTrig(node.fn, arg.decimal, unit), exact: null };
        }
        case 'asin':
        case 'acos':
        case 'atan': {
          if (arg.exact) {
            const ex = exactInverseTrig(node.fn, arg.exact, unit);
            if (ex) return { decimal: exactValueToDecimal(ex), exact: ex };
          }
          return { decimal: decimalInverseTrig(node.fn, arg.decimal, unit), exact: null };
        }
        case 'sinh':
          return { decimal: Decimal.sinh(arg.decimal), exact: arg.decimal.isZero() ? exactFromInt(0) : null };
        case 'cosh':
          return { decimal: Decimal.cosh(arg.decimal), exact: arg.decimal.isZero() ? exactFromInt(1) : null };
        case 'tanh':
          return { decimal: Decimal.tanh(arg.decimal), exact: arg.decimal.isZero() ? exactFromInt(0) : null };
        case 'asinh':
          return { decimal: Decimal.asinh(arg.decimal), exact: arg.decimal.isZero() ? exactFromInt(0) : null };
        case 'acosh':
          if (arg.decimal.lt(1)) throw new CasioError('Math ERROR', 'acosh domain error');
          return { decimal: Decimal.acosh(arg.decimal), exact: arg.decimal.eq(1) ? exactFromInt(0) : null };
        case 'atanh':
          if (arg.decimal.abs().gte(1)) throw new CasioError('Math ERROR', 'atanh domain error');
          return { decimal: Decimal.atanh(arg.decimal), exact: arg.decimal.isZero() ? exactFromInt(0) : null };
        case 'rnd': {
          const rounded = roundForCasioRnd(arg.decimal, ctx.setup.numberFormat);
          return { decimal: rounded, exact: exactFromRational(BigRational.fromDecimalString(rounded.toFixed())) };
        }
        case 'statP':
        case 'statQ':
        case 'statR':
        case 'statToT':
        case 'statXHat':
        case 'statXHat1':
        case 'statXHat2':
        case 'statYHat': {
          if (!ctx.stat) throw new CasioError('Variable ERROR', 'No STAT data');
          const res = evalStatEstimator(ctx.stat, node.fn, arg.decimal);
          return { decimal: res, exact: null };
        }
      }
    }

    case 'call2': {
      const a1 = evalAst(node.arg1, ctx, localScope);
      const a2 = evalAst(node.arg2, ctx, localScope);

      if (node.fn === 'ranInt') {
        if (!a1.decimal.isInteger() || !a2.decimal.isInteger() || a1.decimal.gt(a2.decimal)) {
          throw new CasioError('Argument ERROR', 'RanInt# requires integers a <= b');
        }
        const min = a1.decimal.toNumber();
        const max = a2.decimal.toNumber();
        const u = ctx.rng ? ctx.rng() : Math.random();
        const val = Math.floor(u * (max - min + 1)) + min;
        return { decimal: new Decimal(val), exact: exactFromInt(val) };
      }

      if (node.fn === 'pol') {
        const x = a1.decimal;
        const y = a2.decimal;
        const r = x.pow(2).plus(y.pow(2)).sqrt();
        const thetaRad = Decimal.atan2(y, x);
        const theta = fromRadiansDecimal(thetaRad, ctx.setup.angleUnit);
        const rFmt = formatDecimalOutput(r, ctx.setup.numberFormat);
        const tFmt = formatDecimalOutput(theta, ctx.setup.numberFormat);
        return {
          decimal: r,
          exact: null,
          multiOutputs: [
            { label: 'r', latex: rFmt.latex, plain: rFmt.plain, decimal: r },
            { label: '\\theta', latex: tFmt.latex, plain: tFmt.plain, decimal: theta },
          ],
          assignedVars: {
            X: { decimal: r, exact: null },
            Y: { decimal: theta, exact: null },
          },
        };
      }

      // Rec(r, theta)
      const r = a1.decimal;
      if (r.isNegative()) throw new CasioError('Math ERROR', 'Rec radius must be >= 0');
      const rad = toRadiansDecimal(a2.decimal, ctx.setup.angleUnit);
      const x = r.mul(Decimal.cos(rad));
      const y = r.mul(Decimal.sin(rad));
      const xFmt = formatDecimalOutput(x, ctx.setup.numberFormat);
      const yFmt = formatDecimalOutput(y, ctx.setup.numberFormat);
      return {
        decimal: x,
        exact: null,
        multiOutputs: [
          { label: 'X', latex: xFmt.latex, plain: xFmt.plain, decimal: x },
          { label: 'Y', latex: yFmt.latex, plain: yFmt.plain, decimal: y },
        ],
        assignedVars: {
          X: { decimal: x, exact: null },
          Y: { decimal: y, exact: null },
        },
      };
    }

    case 'derivative': {
      const atEval = evalAst(node.at, ctx, localScope);
      const x0 = atEval.decimal;
      const h = Decimal.max(x0.abs(), 1).mul('1e-8');
      const evalAt = (x: Decimal): Decimal =>
        evalAst(node.body, ctx, { ...localScope, [node.variable]: { decimal: x, exact: null } }).decimal;
      // 5-point central finite difference stencil (O(h^4) accuracy)
      const f1 = evalAt(x0.plus(h));
      const fm1 = evalAt(x0.minus(h));
      const f2 = evalAt(x0.plus(h.mul(2)));
      const fm2 = evalAt(x0.minus(h.mul(2)));
      const deriv = fm2.minus(f2).plus(f1.minus(fm1).mul(8)).div(h.mul(12));
      return { decimal: deriv, exact: null };
    }

    case 'integral': {
      const a = evalAst(node.lower, ctx, localScope).decimal;
      const b = evalAst(node.upper, ctx, localScope).decimal;
      if (a.eq(b)) return { decimal: new Decimal(0), exact: exactFromInt(0) };
      const sign = a.gt(b) ? -1 : 1;
      const lo = a.gt(b) ? b : a;
      const hi = a.gt(b) ? a : b;
      const f = (x: Decimal): Decimal =>
        evalAst(node.body, ctx, { ...localScope, [node.variable]: { decimal: x, exact: null } }).decimal;
      const val = adaptiveSimpsonDecimal(f, lo, hi, new Decimal('1e-12'), 10);
      return { decimal: sign < 0 ? val.neg() : val, exact: null };
    }

    case 'sum': {
      const loEval = evalAst(node.lower, ctx, localScope);
      const hiEval = evalAst(node.upper, ctx, localScope);
      if (!loEval.decimal.isInteger() || !hiEval.decimal.isInteger()) {
        throw new CasioError('Argument ERROR', 'Summation bounds must be integers');
      }
      const lo = loEval.decimal.toNumber();
      const hi = hiEval.decimal.toNumber();
      if (hi < lo) return { decimal: new Decimal(0), exact: exactFromInt(0) };
      if (hi - lo > 5000) throw new CasioError('Argument ERROR', 'Summation range too large');

      let accDec = new Decimal(0);
      let accExact: ExactValue | null = exactFromInt(0);
      for (let k = lo; k <= hi; k++) {
        const term = evalAst(node.body, ctx, {
          ...localScope,
          [node.variable]: { decimal: new Decimal(k), exact: exactFromInt(k) },
        });
        accDec = accDec.plus(term.decimal);
        accExact = accExact && term.exact ? addExact(accExact, term.exact) : null;
      }
      return { decimal: accDec, exact: accExact };
    }

    case 'equation':
      throw new CasioError('Syntax ERROR', 'Equation = only valid in SOLVE');
  }
}

function absSafeNum(n: bigint): number {
  return n < 0n ? Number(-n) : Number(n);
}

function findExactRationalLog(base: BigRational, target: BigRational): BigRational | null {
  if (base.isOne()) return null;
  if (target.isOne()) return BigRational.ZERO;
  // Check small rational exponents p/q with |p| <= 20, q <= 6
  const maxQ = 6;
  for (let q = 1; q <= maxQ; q++) {
    // base^(p/q) == target  <=>  base^p == target^q
    let targetQ: BigRational;
    try {
      targetQ = target.powInt(q);
    } catch {
      continue;
    }
    for (let p = -20; p <= 20; p++) {
      if (p === 0) continue;
      if (q > 1 && Math.abs(p) % q === 0) continue;
      try {
        if (base.powInt(p).equals(targetQ)) {
          return new BigRational(BigInt(p), BigInt(q));
        }
      } catch {
        continue;
      }
    }
  }
  return null;
}

function simpsonRule(
  a: Decimal,
  b: Decimal,
  fa: Decimal,
  fm: Decimal,
  fb: Decimal,
): Decimal {
  return b.minus(a).div(6).mul(fa.plus(fm.mul(4)).plus(fb));
}

function adaptiveSimpsonDecimal(
  f: (x: Decimal) => Decimal,
  a: Decimal,
  b: Decimal,
  tol: Decimal,
  maxDepth: number,
): Decimal {
  const m = a.plus(b).div(2);
  const fa = f(a);
  const fm = f(m);
  const fb = f(b);
  const whole = simpsonRule(a, b, fa, fm, fb);

  function recurse(
    lo: Decimal,
    hi: Decimal,
    flo: Decimal,
    fmid: Decimal,
    fhi: Decimal,
    sWhole: Decimal,
    eps: Decimal,
    depth: number,
  ): Decimal {
    const mid = lo.plus(hi).div(2);
    const lMid = lo.plus(mid).div(2);
    const rMid = mid.plus(hi).div(2);
    const flm = f(lMid);
    const frm = f(rMid);
    const sLeft = simpsonRule(lo, mid, flo, flm, fmid);
    const sRight = simpsonRule(mid, hi, fmid, frm, fhi);
    const delta = sLeft.plus(sRight).minus(sWhole);
    if (depth <= 0 || delta.abs().lte(eps.mul(15))) {
      return sLeft.plus(sRight).plus(delta.div(15));
    }
    return recurse(lo, mid, flo, flm, fmid, sLeft, eps.div(2), depth - 1).plus(
      recurse(mid, hi, fmid, frm, fhi, sRight, eps.div(2), depth - 1),
    );
  }

  return recurse(a, b, fa, fm, fb, whole, tol, maxDepth);
}

export function evaluateAstWithSideEffects(
  ast: CasioNode,
  ctx: EvalContext,
): { result: EvalResult; assignedVars?: Partial<Record<VarName, StoredValue>> } {
  const res = evalAst(ast, ctx);
  let exactVal = res.exact;

  // Fallback symbolic check via standalone ComputeEngine only for self-contained expressions
  if (!exactVal && !astContainsRuntimeSymbols(ast)) {
    exactVal = simplifyExactWithComputeEngine(ast, ctx.setup.angleUnit);
  }

  const decFmt = formatDecimalOutput(res.decimal, ctx.setup.numberFormat, ctx.engShift ?? 0);
  const canShowExact =
    exactVal !== null &&
    isCasioExactDisplayable(exactVal) &&
    ctx.setup.numberFormat.type === 'Norm' &&
    (ctx.engShift ?? 0) === 0;

  let exactLatex: string | null = null;
  let exactPlain: string | null = null;
  let mixedLatex: string | null = null;
  let mixedPlain: string | null = null;

  if (canShowExact && exactVal) {
    exactLatex = exactValueToLatex(exactVal, false);
    exactPlain = exactValueToPlain(exactVal, false);
    if (exactVal.kind === 'surd') {
      const rat = exactVal.value.asRational();
      if (rat && rat.toMixed() !== null) {
        mixedLatex = exactValueToLatex(exactVal, true);
        mixedPlain = exactValueToPlain(exactVal, true);
      }
    }
  }

  const preferMixed = ctx.setup.fractionFormat === 'ab/c' && mixedLatex !== null;
  let defaultDisplay: EvalResult['defaultDisplay'] = 'decimal';
  if (!ctx.forceDecimal && ctx.setup.ioMode === 'MthIO' && exactLatex !== null) {
    defaultDisplay = preferMixed ? 'mixed' : 'exact';
  } else if (!ctx.forceDecimal && ctx.setup.ioMode === 'LineIO' && exactVal?.kind === 'surd' && exactVal.value.isRational()) {
    defaultDisplay = preferMixed ? 'mixed' : 'exact';
  }

  return {
    result: {
      exactLatex,
      mixedLatex,
      exactPlain,
      mixedPlain,
      decimalLatex: decFmt.latex,
      decimalPlain: decFmt.plain,
      lineLatex: preferMixed && mixedLatex ? mixedLatex : exactLatex ?? decFmt.latex,
      decimalValue: cleanDecimalNoise(res.decimal),
      exactValue: exactVal,
      defaultDisplay,
      multiOutputs: res.multiOutputs,
    },
    assignedVars: res.assignedVars,
  };
}

function astContainsRuntimeSymbols(node: CasioNode): boolean {
  switch (node.type) {
    case 'var':
    case 'statSymbol':
      return true;
    case 'const':
      return node.name === 'ran';
    case 'unary':
    case 'postfix':
    case 'call':
    case 'angleCast':
      return astContainsRuntimeSymbols(node.arg);
    case 'dms':
      return (
        astContainsRuntimeSymbols(node.deg) ||
        (node.min ? astContainsRuntimeSymbols(node.min) : false) ||
        (node.sec ? astContainsRuntimeSymbols(node.sec) : false)
      );
    case 'mixed':
      return astContainsRuntimeSymbols(node.whole) || astContainsRuntimeSymbols(node.num) || astContainsRuntimeSymbols(node.den);
    case 'binary':
    case 'equation':
      return astContainsRuntimeSymbols(node.left) || astContainsRuntimeSymbols(node.right);
    case 'root':
      return astContainsRuntimeSymbols(node.index) || astContainsRuntimeSymbols(node.arg);
    case 'logBase':
      return astContainsRuntimeSymbols(node.base) || astContainsRuntimeSymbols(node.arg);
    case 'call2':
      return astContainsRuntimeSymbols(node.arg1) || astContainsRuntimeSymbols(node.arg2);
    case 'integral':
    case 'sum':
      return astContainsRuntimeSymbols(node.lower) || astContainsRuntimeSymbols(node.upper) || astContainsRuntimeSymbols(node.body);
    case 'derivative':
      return astContainsRuntimeSymbols(node.at) || astContainsRuntimeSymbols(node.body);
    default:
      return false;
  }
}

export function evaluateAst(ast: CasioNode, ctx: EvalContext): EvalResult {
  return evaluateAstWithSideEffects(ast, ctx).result;
}

export function evaluateExpression(
  input: string,
  partialCtx: Partial<EvalContext> & { setup?: SetupState; memory?: MemoryState } = {},
): { result: EvalResult; ast: CasioNode; assignedVars?: Partial<Record<VarName, StoredValue>> } {
  const ctx: EvalContext = {
    setup: partialCtx.setup ?? createDefaultSetup(),
    memory: partialCtx.memory ?? createDefaultMemory(),
    overrides: partialCtx.overrides,
    stat: partialCtx.stat,
    forceDecimal: partialCtx.forceDecimal,
    engShift: partialCtx.engShift,
    allowEquation: partialCtx.allowEquation,
    rng: partialCtx.rng,
  };
  const ast = parseCasioLatex(input, { allowEquation: ctx.allowEquation });
  const { result, assignedVars } = evaluateAstWithSideEffects(ast, ctx);
  return { result, ast, assignedVars };
}

export function evaluateDecimalOnly(ast: CasioNode, ctx: EvalContext): Decimal {
  return evalAst(ast, ctx).decimal;
}

export function computeStatHelperSafe(stat: StatSnapshot) {
  return computeStatMetrics(stat);
}
