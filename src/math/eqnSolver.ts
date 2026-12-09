import Decimal from 'decimal.js';
import { CasioError } from './errors';
import { BigRational, absBigInt, lcmBigInt } from './rational';
import {
  ExactValue,
  SurdSum,
  bigIntSqrt,
  exactFromInt,
  exactFromRational,
  exactValueToDecimal,
  exactValueToLatex,
  exactValueToPlain,
  isCasioExactDisplayable,
} from './surd';
import { formatDecimalOutput } from './evaluator';
import type { NumberFormat } from './types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export interface EqnSolutionItem {
  label: string;
  exactLatex: string | null;
  exactPlain: string | null;
  decimalLatex: string;
  decimalPlain: string;
  decimalValue: Decimal | null;
  isComplex?: boolean;
}

export interface EqnSolveResult {
  status: 'unique' | 'no-solution' | 'infinite-solutions';
  items: EqnSolutionItem[];
}

function parseCoeff(raw: string): { decimal: Decimal; rational: BigRational | null } {
  const trimmed = raw.trim() || '0';
  let dec: Decimal;
  try {
    dec = new Decimal(trimmed);
  } catch {
    throw new CasioError('Syntax ERROR', `Invalid coefficient: ${raw}`);
  }
  try {
    return { decimal: dec, rational: BigRational.fromDecimalString(trimmed) };
  } catch {
    return { decimal: dec, rational: null };
  }
}

function formatComplexDecimalLatex(re: Decimal, im: Decimal, fmt: NumberFormat): { latex: string; plain: string } {
  const cleanRe = re.abs().lt('1e-20') ? new Decimal(0) : re;
  const cleanIm = im.abs().lt('1e-20') ? new Decimal(0) : im;
  const imNeg = cleanIm.isNegative();
  const absImFmt = formatDecimalOutput(cleanIm.abs(), fmt);
  const imPartLatex = absImFmt.latex === '1' ? 'i' : `${absImFmt.latex}i`;
  const imPartPlain = absImFmt.plain === '1' ? 'i' : `${absImFmt.plain}i`;

  if (cleanRe.isZero()) {
    if (cleanIm.isZero()) return { latex: '0', plain: '0' };
    return {
      latex: imNeg ? `-${imPartLatex}` : imPartLatex,
      plain: imNeg ? `-${imPartPlain}` : imPartPlain,
    };
  }
  const reFmt = formatDecimalOutput(cleanRe, fmt);
  if (cleanIm.isZero()) return reFmt;
  return {
    latex: `${reFmt.latex}${imNeg ? '-' : '+'}${imPartLatex}`,
    plain: `${reFmt.plain} ${imNeg ? '-' : '+'} ${imPartPlain}`,
  };
}

function makeExactItem(
  label: string,
  exactVal: ExactValue | null,
  decVal: Decimal,
  fmt: NumberFormat,
): EqnSolutionItem {
  const decFmt = formatDecimalOutput(decVal, fmt);
  const showExact = exactVal !== null && isCasioExactDisplayable(exactVal);
  return {
    label,
    exactLatex: showExact ? exactValueToLatex(exactVal!, false) : null,
    exactPlain: showExact ? exactValueToPlain(exactVal!, false) : null,
    decimalLatex: decFmt.latex,
    decimalPlain: decFmt.plain,
    decimalValue: decVal,
    isComplex: false,
  };
}

function makeComplexItem(
  label: string,
  exactVal: ExactValue | null,
  re: Decimal,
  im: Decimal,
  fmt: NumberFormat,
): EqnSolutionItem {
  const decFmt = formatComplexDecimalLatex(re, im, fmt);
  const showExact = exactVal !== null && isCasioExactDisplayable(exactVal);
  return {
    label,
    exactLatex: showExact ? exactValueToLatex(exactVal!, false) : null,
    exactPlain: showExact ? exactValueToPlain(exactVal!, false) : null,
    decimalLatex: decFmt.latex,
    decimalPlain: decFmt.plain,
    decimalValue: null,
    isComplex: true,
  };
}

export function solveLinearSystem(
  matrixRaw: string[][],
  fmt: NumberFormat,
): EqnSolveResult {
  const n = matrixRaw.length; // 2 or 3
  const labels = n === 2 ? ['X', 'Y'] : ['X', 'Y', 'Z'];
  const parsed = matrixRaw.map((row) => row.map(parseCoeff));
  const allRational = parsed.every((row) => row.every((c) => c.rational !== null));

  if (allRational) {
    const M = parsed.map((row) => row.map((c) => c.rational!));
    let rank = 0;
    for (let col = 0; col < n; col++) {
      let pivot = -1;
      for (let r = rank; r < n; r++) {
        if (!M[r][col].isZero()) {
          pivot = r;
          break;
        }
      }
      if (pivot === -1) continue;
      if (pivot !== rank) {
        const tmp = M[rank];
        M[rank] = M[pivot];
        M[pivot] = tmp;
      }
      const pv = M[rank][col];
      for (let j = col; j <= n; j++) M[rank][j] = M[rank][j].div(pv);
      for (let r = 0; r < n; r++) {
        if (r === rank || M[r][col].isZero()) continue;
        const factor = M[r][col];
        for (let j = col; j <= n; j++) M[r][j] = M[r][j].sub(factor.mul(M[rank][j]));
      }
      rank++;
    }

    if (rank < n) {
      for (let r = rank; r < n; r++) {
        if (!M[r][n].isZero()) {
          return { status: 'no-solution', items: [] };
        }
      }
      return { status: 'infinite-solutions', items: [] };
    }

    const items = M.map((row, idx) => {
      const q = row[n];
      return makeExactItem(labels[idx], exactFromRational(q), q.toDecimal(), fmt);
    });
    return { status: 'unique', items };
  }

  // Decimal Gaussian elimination fallback
  const D = parsed.map((row) => row.map((c) => c.decimal));
  let rank = 0;
  for (let col = 0; col < n; col++) {
    let pivot = rank;
    for (let r = rank + 1; r < n; r++) {
      if (D[r][col].abs().gt(D[pivot][col].abs())) pivot = r;
    }
    if (D[pivot][col].abs().lt('1e-26')) continue;
    if (pivot !== rank) {
      const tmp = D[rank];
      D[rank] = D[pivot];
      D[pivot] = tmp;
    }
    const pv = D[rank][col];
    for (let j = col; j <= n; j++) D[rank][j] = D[rank][j].div(pv);
    for (let r = 0; r < n; r++) {
      if (r === rank) continue;
      const factor = D[r][col];
      for (let j = col; j <= n; j++) D[r][j] = D[r][j].minus(factor.mul(D[rank][j]));
    }
    rank++;
  }

  if (rank < n) {
    for (let r = rank; r < n; r++) {
      if (D[r][n].abs().gt('1e-18')) return { status: 'no-solution', items: [] };
    }
    return { status: 'infinite-solutions', items: [] };
  }

  return {
    status: 'unique',
    items: D.map((row, idx) => makeExactItem(labels[idx], null, row[n], fmt)),
  };
}

function solveQuadraticRational(
  a: BigRational,
  b: BigRational,
  c: BigRational,
  fmt: NumberFormat,
): EqnSolutionItem[] {
  const twoA = a.mul(BigRational.fromInt(2));
  const disc = b.mul(b).sub(a.mul(c).mul(BigRational.fromInt(4)));
  const vertexX = b.neg().div(twoA);
  const vertexY = c.sub(b.mul(b).div(a.mul(BigRational.fromInt(4))));
  const minOrMaxLabelX = a.isPositive() ? 'Xmin' : 'Xmax';
  const minOrMaxLabelY = a.isPositive() ? 'Ymin' : 'Ymax';

  const items: EqnSolutionItem[] = [];

  if (disc.isZero()) {
    items.push(makeExactItem('X', exactFromRational(vertexX), vertexX.toDecimal(), fmt));
  } else if (disc.isPositive()) {
    const sqrtDisc = SurdSum.fromRational(disc).sqrt();
    if (sqrtDisc) {
      const center = SurdSum.fromRational(b.neg());
      const x1Surd = center.add(sqrtDisc).scale(twoA.inv());
      const x2Surd = center.sub(sqrtDisc).scale(twoA.inv());
      items.push(makeExactItem('X₁', { kind: 'surd', value: x1Surd }, x1Surd.toDecimal(), fmt));
      items.push(makeExactItem('X₂', { kind: 'surd', value: x2Surd }, x2Surd.toDecimal(), fmt));
    } else {
      const s = disc.toDecimal().sqrt();
      const dec2a = twoA.toDecimal();
      items.push(makeExactItem('X₁', null, b.neg().toDecimal().plus(s).div(dec2a), fmt));
      items.push(makeExactItem('X₂', null, b.neg().toDecimal().minus(s).div(dec2a), fmt));
    }
  } else {
    // Complex conjugate roots: vertexX ± (sqrt(-disc) / 2|a|) * i
    const negDisc = disc.neg();
    const sqrtNegDisc = SurdSum.fromRational(negDisc).sqrt();
    const reSurd = SurdSum.fromRational(vertexX);
    if (sqrtNegDisc) {
      const imMag = sqrtNegDisc.scale(twoA.abs().inv());
      const c1: ExactValue = { kind: 'complex', re: reSurd, im: imMag };
      const c2: ExactValue = { kind: 'complex', re: reSurd, im: imMag.neg() };
      const imDec = imMag.toDecimal();
      const reDec = vertexX.toDecimal();
      items.push(makeComplexItem('X₁', c1, reDec, imDec, fmt));
      items.push(makeComplexItem('X₂', c2, reDec, imDec.neg(), fmt));
    } else {
      const imDec = negDisc.toDecimal().sqrt().div(twoA.abs().toDecimal());
      const reDec = vertexX.toDecimal();
      items.push(makeComplexItem('X₁', null, reDec, imDec, fmt));
      items.push(makeComplexItem('X₂', null, reDec, imDec.neg(), fmt));
    }
  }

  items.push(makeExactItem(minOrMaxLabelX, exactFromRational(vertexX), vertexX.toDecimal(), fmt));
  items.push(makeExactItem(minOrMaxLabelY, exactFromRational(vertexY), vertexY.toDecimal(), fmt));
  return items;
}

export function solveQuadratic(
  aRaw: string,
  bRaw: string,
  cRaw: string,
  fmt: NumberFormat,
): EqnSolveResult {
  const a = parseCoeff(aRaw);
  const b = parseCoeff(bRaw);
  const c = parseCoeff(cRaw);
  if (a.decimal.isZero()) {
    throw new CasioError('Math ERROR', 'Leading coefficient a cannot be 0');
  }
  if (a.rational && b.rational && c.rational) {
    return {
      status: 'unique',
      items: solveQuadraticRational(a.rational, b.rational, c.rational, fmt),
    };
  }

  const twoA = a.decimal.mul(2);
  const disc = b.decimal.pow(2).minus(a.decimal.mul(c.decimal).mul(4));
  const vx = b.decimal.neg().div(twoA);
  const vy = c.decimal.minus(b.decimal.pow(2).div(a.decimal.mul(4)));
  const minOrMaxLabelX = a.decimal.isPositive() ? 'Xmin' : 'Xmax';
  const minOrMaxLabelY = a.decimal.isPositive() ? 'Ymin' : 'Ymax';
  const items: EqnSolutionItem[] = [];

  if (disc.abs().lt('1e-28')) {
    items.push(makeExactItem('X', null, vx, fmt));
  } else if (disc.gt(0)) {
    const s = disc.sqrt();
    items.push(makeExactItem('X₁', null, b.decimal.neg().plus(s).div(twoA), fmt));
    items.push(makeExactItem('X₂', null, b.decimal.neg().minus(s).div(twoA), fmt));
  } else {
    const im = disc.neg().sqrt().div(twoA.abs());
    items.push(makeComplexItem('X₁', null, vx, im, fmt));
    items.push(makeComplexItem('X₂', null, vx, im.neg(), fmt));
  }
  items.push(makeExactItem(minOrMaxLabelX, null, vx, fmt));
  items.push(makeExactItem(minOrMaxLabelY, null, vy, fmt));
  return { status: 'unique', items };
}

function getDivisors(n: bigint): bigint[] {
  const absN = absBigInt(n);
  if (absN === 0n) return [1n];
  if (absN > 10_000_000n) return [1n];
  const small: bigint[] = [];
  const large: bigint[] = [];
  const limit = bigIntSqrt(absN);
  for (let d = 1n; d <= limit; d++) {
    if (absN % d === 0n) {
      small.push(d);
      const q = absN / d;
      if (q !== d) large.push(q);
    }
  }
  return [...small, ...large.reverse()];
}

function findRationalRootCubic(
  a: BigRational,
  b: BigRational,
  c: BigRational,
  d: BigRational,
): BigRational | null {
  if (d.isZero()) return BigRational.ZERO;
  const denLcm = lcmBigInt(lcmBigInt(a.den, b.den), lcmBigInt(c.den, d.den));
  const A = a.num * (denLcm / a.den);
  const B = b.num * (denLcm / b.den);
  const C = c.num * (denLcm / c.den);
  const D = d.num * (denLcm / d.den);

  const pDivs = getDivisors(D);
  const qDivs = getDivisors(A);

  for (const p of pDivs) {
    for (const q of qDivs) {
      for (const sgn of [1n, -1n]) {
        const cand = new BigRational(sgn * p, q);
        // Evaluate A*x^3 + B*x^2 + C*x + D using exact rational Horner
        const r = new BigRational(A)
          .mul(cand)
          .add(new BigRational(B))
          .mul(cand)
          .add(new BigRational(C))
          .mul(cand)
          .add(new BigRational(D));
        if (r.isZero()) return cand;
      }
    }
  }
  return null;
}

export function solveCubic(
  aRaw: string,
  bRaw: string,
  cRaw: string,
  dRaw: string,
  fmt: NumberFormat,
): EqnSolveResult {
  const a = parseCoeff(aRaw);
  const b = parseCoeff(bRaw);
  const c = parseCoeff(cRaw);
  const d = parseCoeff(dRaw);

  if (a.decimal.isZero()) {
    throw new CasioError('Math ERROR', 'Leading coefficient a cannot be 0');
  }

  // Exact rational root deflation when possible!
  if (a.rational && b.rational && c.rational && d.rational) {
    const r0 = findRationalRootCubic(a.rational, b.rational, c.rational, d.rational);
    if (r0) {
      // Synthetic division: a*x^3 + b*x^2 + c*x + d = (x - r0)(qA*x^2 + qB*x + qC)
      const qA = a.rational;
      const qB = b.rational.add(qA.mul(r0));
      const qC = c.rational.add(qB.mul(r0));
      const quadItems = solveQuadraticRational(qA, qB, qC, fmt).filter(
        (item) => item.label === 'X' || item.label === 'X₁' || item.label === 'X₂',
      );
      const r0Item = makeExactItem('X₁', exactFromRational(r0), r0.toDecimal(), fmt);
      const all = [r0Item, ...quadItems];
      // Deduplicate identical roots while preserving Casio root labels
      const deduped: EqnSolutionItem[] = [];
      for (const item of all) {
        const dup = deduped.some((existing) => {
          if (item.isComplex || existing.isComplex) {
            return existing.decimalLatex === item.decimalLatex;
          }
          if (existing.decimalValue && item.decimalValue) {
            return existing.decimalValue.minus(item.decimalValue).abs().lt('1e-18');
          }
          return false;
        });
        if (!dup) deduped.push(item);
      }
      const relabeled = deduped.map((item, i) => ({
        ...item,
        label: deduped.length === 1 ? 'X' : `X${['₁', '₂', '₃'][i] ?? i + 1}`,
      }));
      return { status: 'unique', items: relabeled };
    }
  }

  // Depressed cubic: t^3 + p t + q = 0 via x = t - b/(3a)
  const A = b.decimal.div(a.decimal);
  const B = c.decimal.div(a.decimal);
  const C = d.decimal.div(a.decimal);
  const shift = A.div(3);
  const p = B.minus(A.pow(2).div(3));
  const q = A.pow(3).mul(2).div(27).minus(A.mul(B).div(3)).plus(C);

  const disc = q.div(2).pow(2).plus(p.div(3).pow(3));
  const items: EqnSolutionItem[] = [];

  if (disc.abs().lt('1e-26')) {
    if (p.abs().lt('1e-26') && q.abs().lt('1e-26')) {
      items.push(makeExactItem('X', null, shift.neg(), fmt));
    } else {
      const t1 = q.mul(3).div(p);
      const t2 = q.mul(-3).div(p.mul(2));
      items.push(makeExactItem('X₁', null, t1.minus(shift), fmt));
      items.push(makeExactItem('X₂', null, t2.minus(shift), fmt));
    }
  } else if (disc.gt(0)) {
    // One real root + two complex conjugate roots
    const s = disc.sqrt();
    const u3 = q.neg().div(2).plus(s);
    const v3 = q.neg().div(2).minus(s);
    const cbrt = (val: Decimal): Decimal => {
      if (val.isZero()) return new Decimal(0);
      const absRoot = val.abs().pow(new Decimal(1).div(3));
      return val.isNegative() ? absRoot.neg() : absRoot;
    };
    const u = cbrt(u3);
    const v = cbrt(v3);
    const x1 = u.plus(v).minus(shift);
    const re = u.plus(v).div(-2).minus(shift);
    const im = u.minus(v).mul(new Decimal(3).sqrt().div(2));
    items.push(makeExactItem('X₁', null, x1, fmt));
    items.push(makeComplexItem('X₂', null, re, im.abs(), fmt));
    items.push(makeComplexItem('X₃', null, re, im.abs().neg(), fmt));
  } else {
    // Casus irreducibilis: three distinct real roots via Viète trigonometric method
    const pi = Decimal.acos(-1);
    const r = p.neg().div(3).sqrt();
    const arg = q.neg().div(2).div(r.pow(3));
    const clamped = Decimal.min(1, Decimal.max(-1, arg));
    const phi = Decimal.acos(clamped);
    const roots = [0, 1, 2].map((k) =>
      r.mul(2).mul(Decimal.cos(phi.plus(pi.mul(2 * k)).div(3))).minus(shift),
    );
    roots.sort((x, y) => y.cmp(x));
    roots.forEach((rt, idx) => {
      items.push(makeExactItem(`X${['₁', '₂', '₃'][idx]}`, null, rt, fmt));
    });
  }

  return { status: 'unique', items };
}

export { exactFromInt, exactValueToDecimal };
