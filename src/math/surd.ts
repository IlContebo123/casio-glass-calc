import Decimal from 'decimal.js';
import { CasioError } from './errors';
import { BigRational, absBigInt, gcdBigInt } from './rational';

export function bigIntSqrt(n: bigint): bigint {
  if (n < 0n) throw new CasioError('Math ERROR', 'Square root of negative integer');
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) >> 1n;
  while (y < x) {
    x = y;
    y = (x + n / x) >> 1n;
  }
  return x;
}

export function isPerfectSquareBigInt(n: bigint): bigint | null {
  if (n < 0n) return null;
  const r = bigIntSqrt(n);
  return r * r === n ? r : null;
}

export function bigIntNthRoot(n: bigint, k: number): bigint {
  if (n < 0n) throw new CasioError('Math ERROR');
  if (k <= 0 || !Number.isInteger(k)) throw new CasioError('Argument ERROR');
  if (n < 2n || k === 1) return n;
  const kb = BigInt(k);
  let low = 1n;
  let high = n;
  while (low <= high) {
    const mid = (low + high) >> 1n;
    const p = mid ** kb;
    if (p === n) return mid;
    if (p < n) low = mid + 1n;
    else high = mid - 1n;
  }
  return high;
}

/**
 * Extracts square factors: n = outside^2 * inside with `inside` square-free (for |n| <= 10^14).
 */
export function extractSquareFree(n: bigint): { outside: bigint; inside: bigint } {
  if (n === 0n) return { outside: 0n, inside: 0n };
  const absN = absBigInt(n);
  const exactRoot = isPerfectSquareBigInt(absN);
  if (exactRoot !== null) {
    return { outside: exactRoot, inside: 1n };
  }
  if (absN > 10_000_000_000_000_000n) {
    // Only extract small prime squares for giant integers so we stay bounded & deterministic
    let rem = absN;
    let out = 1n;
    for (const p of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n]) {
      const sq = p * p;
      while (rem % sq === 0n) {
        out *= p;
        rem /= sq;
      }
    }
    return { outside: out, inside: rem };
  }

  let rem = absN;
  let out = 1n;
  while (rem % 4n === 0n) {
    out *= 2n;
    rem /= 4n;
  }
  let p = 3n;
  while (p * p <= rem) {
    const sq = p * p;
    while (rem % sq === 0n) {
      out *= p;
      rem /= sq;
    }
    p += 2n;
    if (p > 100_000n && p * p < rem) {
      const r = isPerfectSquareBigInt(rem);
      if (r !== null) {
        out *= r;
        rem = 1n;
      }
      break;
    }
  }
  return { outside: out, inside: rem };
}

export function extractNthPower(n: bigint, index: number): { outside: bigint; inside: bigint } {
  if (n === 0n) return { outside: 0n, inside: 0n };
  const absN = absBigInt(n);
  if (index === 2) return extractSquareFree(absN);
  if (absN > 10_000_000_000_000n) {
    return { outside: 1n, inside: absN };
  }
  let rem = absN;
  let out = 1n;
  const k = BigInt(index);
  let p = 2n;
  while (p ** k <= rem) {
    const pk = p ** k;
    while (rem % pk === 0n) {
      out *= p;
      rem /= pk;
    }
    p += p === 2n ? 1n : 2n;
    if (p > 10_000n) break;
  }
  return { outside: out, inside: rem };
}

function rationalSqrtExact(q: BigRational): SurdSum {
  if (q.isNegative()) {
    throw new CasioError('Math ERROR', 'Square root of negative number');
  }
  if (q.isZero()) return SurdSum.ZERO;
  const numEx = extractSquareFree(q.num);
  const denEx = extractSquareFree(q.den);
  const g = gcdBigInt(numEx.inside, denEx.inside);
  const radicand = (numEx.inside / g) * (denEx.inside / g);
  const coeff = new BigRational(numEx.outside * g, denEx.outside * denEx.inside);
  return SurdSum.fromTerm(coeff, radicand);
}

function solveRationalLinearSystem(matrix: BigRational[][], rhs: BigRational[]): BigRational[] | null {
  const n = rhs.length;
  const A = matrix.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = -1;
    for (let row = col; row < n; row++) {
      if (!A[row][col].isZero()) {
        pivot = row;
        break;
      }
    }
    if (pivot === -1) return null;
    if (pivot !== col) {
      const tmp = A[col];
      A[col] = A[pivot];
      A[pivot] = tmp;
    }
    const pv = A[col][col];
    for (let j = col; j <= n; j++) {
      A[col][j] = A[col][j].div(pv);
    }
    for (let row = 0; row < n; row++) {
      if (row === col || A[row][col].isZero()) continue;
      const factor = A[row][col];
      for (let j = col; j <= n; j++) {
        A[row][j] = A[row][j].sub(factor.mul(A[col][j]));
      }
    }
  }
  return A.map((row) => row[n]);
}

/**
 * Exact finite linear combination sum_i (q_i * sqrt(r_i)) with square-free positive r_i.
 * r_i = 1n represents the rational component.
 */
export class SurdSum {
  readonly terms: ReadonlyMap<bigint, BigRational>;

  static readonly ZERO = new SurdSum(new Map());
  static readonly ONE = SurdSum.fromRational(BigRational.ONE);

  constructor(terms: Map<bigint, BigRational>) {
    const cleaned = new Map<bigint, BigRational>();
    for (const [rad, coeff] of terms.entries()) {
      if (rad <= 0n) throw new CasioError('Math ERROR');
      if (!coeff.isZero()) {
        cleaned.set(rad, coeff);
      }
    }
    this.terms = cleaned;
  }

  static fromRational(q: BigRational): SurdSum {
    if (q.isZero()) return SurdSum.ZERO;
    return new SurdSum(new Map([[1n, q]]));
  }

  static fromInt(n: number | bigint): SurdSum {
    return SurdSum.fromRational(BigRational.fromInt(n));
  }

  static fromTerm(coeff: BigRational, radicand: bigint): SurdSum {
    if (coeff.isZero() || radicand === 0n) return SurdSum.ZERO;
    if (radicand < 0n) throw new CasioError('Math ERROR');
    const ex = extractSquareFree(radicand);
    const scaled = coeff.mul(BigRational.fromInt(ex.outside));
    return new SurdSum(new Map([[ex.inside, scaled]]));
  }

  isZero(): boolean {
    return this.terms.size === 0;
  }

  isRational(): boolean {
    if (this.terms.size === 0) return true;
    return this.terms.size === 1 && this.terms.has(1n);
  }

  asRational(): BigRational | null {
    if (this.terms.size === 0) return BigRational.ZERO;
    if (this.terms.size === 1 && this.terms.has(1n)) {
      return this.terms.get(1n) ?? BigRational.ZERO;
    }
    return null;
  }

  termCount(): number {
    return this.terms.size;
  }

  neg(): SurdSum {
    if (this.isZero()) return this;
    const next = new Map<bigint, BigRational>();
    for (const [rad, c] of this.terms.entries()) {
      next.set(rad, c.neg());
    }
    return new SurdSum(next);
  }

  scale(q: BigRational): SurdSum {
    if (q.isZero() || this.isZero()) return SurdSum.ZERO;
    const next = new Map<bigint, BigRational>();
    for (const [rad, c] of this.terms.entries()) {
      next.set(rad, c.mul(q));
    }
    return new SurdSum(next);
  }

  add(other: SurdSum): SurdSum {
    if (this.isZero()) return other;
    if (other.isZero()) return this;
    const next = new Map<bigint, BigRational>(this.terms);
    for (const [rad, c] of other.terms.entries()) {
      const prev = next.get(rad);
      const sum = prev ? prev.add(c) : c;
      if (sum.isZero()) next.delete(rad);
      else next.set(rad, sum);
    }
    return new SurdSum(next);
  }

  sub(other: SurdSum): SurdSum {
    return this.add(other.neg());
  }

  mul(other: SurdSum): SurdSum {
    if (this.isZero() || other.isZero()) return SurdSum.ZERO;
    const next = new Map<bigint, BigRational>();
    for (const [r1, c1] of this.terms.entries()) {
      for (const [r2, c2] of other.terms.entries()) {
        const g = gcdBigInt(r1, r2);
        const rad = (r1 / g) * (r2 / g);
        const termCoeff = c1.mul(c2).mul(BigRational.fromInt(g));
        const prev = next.get(rad);
        const sum = prev ? prev.add(termCoeff) : termCoeff;
        if (sum.isZero()) next.delete(rad);
        else next.set(rad, sum);
      }
    }
    return new SurdSum(next);
  }

  inv(): SurdSum | null {
    if (this.isZero()) {
      throw new CasioError('Math ERROR', 'Division by zero');
    }
    const entries = [...this.terms.entries()];
    if (entries.length === 1) {
      const [r, c] = entries[0];
      const newCoeff = c.inv().div(BigRational.fromInt(r));
      return new SurdSum(new Map([[r, newCoeff]]));
    }
    if (entries.length === 2) {
      const [r1, c1] = entries[0];
      const [r2, c2] = entries[1];
      const conj = new SurdSum(
        new Map([
          [r1, c1],
          [r2, c2.neg()],
        ]),
      );
      const denomRational = c1.mul(c1).mul(BigRational.fromInt(r1)).sub(c2.mul(c2).mul(BigRational.fromInt(r2)));
      if (denomRational.isZero()) {
        throw new CasioError('Math ERROR', 'Division by zero');
      }
      return conj.scale(denomRational.inv());
    }

    // Build multiplicative closure of radicands (max size 8) and invert via exact linear system
    const basisSet = new Set<bigint>([1n]);
    for (const [r] of entries) basisSet.add(r);
    let changed = true;
    while (changed) {
      changed = false;
      const current = [...basisSet];
      for (let i = 0; i < current.length; i++) {
        for (let j = i; j < current.length; j++) {
          const r1 = current[i];
          const r2 = current[j];
          const g = gcdBigInt(r1, r2);
          const prod = (r1 / g) * (r2 / g);
          if (!basisSet.has(prod)) {
            basisSet.add(prod);
            changed = true;
            if (basisSet.size > 8) return null;
          }
        }
      }
    }

    const basis = [...basisSet].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const idxMap = new Map<bigint, number>(basis.map((r, i) => [r, i]));
    const n = basis.length;
    const M: BigRational[][] = Array.from({ length: n }, () =>
      Array.from({ length: n }, () => BigRational.ZERO),
    );
    const rhs: BigRational[] = Array.from({ length: n }, (_, i) =>
      basis[i] === 1n ? BigRational.ONE : BigRational.ZERO,
    );

    for (let j = 0; j < n; j++) {
      const bj = basis[j];
      for (const [rk, ck] of entries) {
        const g = gcdBigInt(bj, rk);
        const prod = (bj / g) * (rk / g);
        const row = idxMap.get(prod);
        if (row === undefined) return null;
        M[row][j] = M[row][j].add(ck.mul(BigRational.fromInt(g)));
      }
    }

    const sol = solveRationalLinearSystem(M, rhs);
    if (!sol) {
      throw new CasioError('Math ERROR', 'Division by zero');
    }
    const res = new Map<bigint, BigRational>();
    for (let i = 0; i < n; i++) {
      if (!sol[i].isZero()) res.set(basis[i], sol[i]);
    }
    return new SurdSum(res);
  }

  div(other: SurdSum): SurdSum | null {
    const inv = other.inv();
    if (!inv) return null;
    return this.mul(inv);
  }

  powInt(exp: number): SurdSum | null {
    if (!Number.isInteger(exp)) return null;
    if (exp === 0) {
      if (this.isZero()) throw new CasioError('Math ERROR', '0^0 is undefined');
      return SurdSum.ONE;
    }
    if (exp < 0) {
      const inv = this.inv();
      if (!inv) return null;
      return inv.powInt(-exp);
    }
    if (exp > 24 && !this.isRational()) return null;
    const rat = this.asRational();
    if (rat) return SurdSum.fromRational(rat.powInt(exp));

    let result = SurdSum.ONE;
    let base: SurdSum = this;
    let e = exp;
    while (e > 0) {
      if (e % 2 === 1) {
        result = result.mul(base);
        if (result.termCount() > 6) return null;
      }
      e = Math.floor(e / 2);
      if (e > 0) {
        base = base.mul(base);
        if (base.termCount() > 6) return null;
      }
    }
    return result;
  }

  sqrt(): SurdSum | null {
    const dec = this.toDecimal();
    if (dec.isNegative()) {
      throw new CasioError('Math ERROR', 'Square root of negative value');
    }
    if (this.isZero()) return SurdSum.ZERO;

    const rat = this.asRational();
    if (rat) return rationalSqrtExact(rat);

    // Denest A + B*sqrt(r) when A^2 - B^2*r is a rational square C^2
    if (this.terms.size === 2 && this.terms.has(1n)) {
      const A = this.terms.get(1n)!;
      let r = 1n;
      let B = BigRational.ZERO;
      for (const [rad, c] of this.terms.entries()) {
        if (rad !== 1n) {
          r = rad;
          B = c;
        }
      }
      if (A.isPositive()) {
        const disc = A.mul(A).sub(B.mul(B).mul(BigRational.fromInt(r)));
        if (!disc.isNegative()) {
          const sn = isPerfectSquareBigInt(disc.num);
          const sd = isPerfectSquareBigInt(disc.den);
          if (sn !== null && sd !== null) {
            const C = new BigRational(sn, sd);
            const two = BigRational.fromInt(2);
            const u = rationalSqrtExact(A.add(C).div(two));
            const v = rationalSqrtExact(A.sub(C).div(two));
            return B.isNegative() ? u.sub(v) : u.add(v);
          }
        }
      }
    }
    return null;
  }

  equals(other: SurdSum): boolean {
    if (this.terms.size !== other.terms.size) return false;
    for (const [rad, c] of this.terms.entries()) {
      const oc = other.terms.get(rad);
      if (!oc || !c.equals(oc)) return false;
    }
    return true;
  }

  toDecimal(): Decimal {
    let acc = new Decimal(0);
    for (const [rad, coeff] of this.terms.entries()) {
      const cDec = coeff.toDecimal();
      if (rad === 1n) {
        acc = acc.plus(cDec);
      } else {
        acc = acc.plus(cDec.mul(new Decimal(rad.toString()).sqrt()));
      }
    }
    return acc;
  }

  private sortedEntries(): Array<[bigint, BigRational]> {
    return [...this.terms.entries()].sort(([a], [b]) => {
      if (a === 1n && b !== 1n) return -1;
      if (b === 1n && a !== 1n) return 1;
      return a < b ? -1 : a > b ? 1 : 0;
    });
  }

  isCompact(): boolean {
    if (this.terms.size > 3) return false;
    for (const [rad, c] of this.terms.entries()) {
      if (rad > 1_000_000n) return false;
      if (c.den > 1_000_000n) return false;
      if (absBigInt(c.num) > 1_000_000_000n) return false;
    }
    return true;
  }

  /**
   * Formats exact surd sum into crisp Casio MthIO LaTeX, e.g.:
   * (1/2)√2 + (1/2)√6 -> \frac{\sqrt{2}+\sqrt{6}}{2}
   */
  toLatex(mixed = false): string {
    if (this.isZero()) return '0';
    const rat = this.asRational();
    if (rat) return rat.toLatex(mixed);

    const entries = this.sortedEntries();
    // Find common denominator across all terms when >1 term or single fraction with radical
    let commonDen = 1n;
    for (const [, c] of entries) {
      const g = gcdBigInt(commonDen, c.den);
      commonDen = (commonDen / g) * c.den;
    }

    const formatNumeratorTerms = (scaleDen: bigint): string => {
      let out = '';
      for (let i = 0; i < entries.length; i++) {
        const [rad, c] = entries[i];
        const intNum = c.num * (scaleDen / c.den);
        const absN = absBigInt(intNum);
        const isNeg = intNum < 0n;
        const signStr = i === 0 ? (isNeg ? '-' : '') : isNeg ? '-' : '+';
        let body: string;
        if (rad === 1n) {
          body = absN.toString();
        } else {
          const radLatex = `\\sqrt{${rad.toString()}}`;
          body = absN === 1n ? radLatex : `${absN.toString()}${radLatex}`;
        }
        out += `${signStr}${body}`;
      }
      return out;
    };

    if (commonDen === 1n) {
      return formatNumeratorTerms(1n);
    }
    const numLatex = formatNumeratorTerms(commonDen);
    return `\\frac{${numLatex}}{${commonDen.toString()}}`;
  }

  toPlainString(mixed = false): string {
    if (this.isZero()) return '0';
    const rat = this.asRational();
    if (rat) return rat.toPlainString(mixed);

    const entries = this.sortedEntries();
    let commonDen = 1n;
    for (const [, c] of entries) {
      const g = gcdBigInt(commonDen, c.den);
      commonDen = (commonDen / g) * c.den;
    }

    const formatTerms = (scaleDen: bigint): string => {
      let out = '';
      for (let i = 0; i < entries.length; i++) {
        const [rad, c] = entries[i];
        const intNum = c.num * (scaleDen / c.den);
        const absN = absBigInt(intNum);
        const isNeg = intNum < 0n;
        const signStr = i === 0 ? (isNeg ? '-' : '') : isNeg ? ' - ' : ' + ';
        let body: string;
        if (rad === 1n) {
          body = absN.toString();
        } else {
          const radStr = `√(${rad.toString()})`;
          body = absN === 1n ? radStr : `${absN.toString()}${radStr}`;
        }
        out += `${signStr}${body}`;
      }
      return out;
    };

    if (commonDen === 1n) {
      return formatTerms(1n);
    }
    const body = formatTerms(commonDen);
    return entries.length > 1 ? `(${body})/${commonDen.toString()}` : `${body}/${commonDen.toString()}`;
  }
}

export type ExactValue =
  | { kind: 'surd'; value: SurdSum }
  | { kind: 'nthRadical'; coeff: BigRational; index: number; radicand: bigint }
  | { kind: 'piMultiple'; coeff: SurdSum }
  | { kind: 'complex'; re: SurdSum; im: SurdSum };

export function exactFromRational(q: BigRational): ExactValue {
  return { kind: 'surd', value: SurdSum.fromRational(q) };
}

export function exactFromInt(n: number | bigint): ExactValue {
  return { kind: 'surd', value: SurdSum.fromInt(n) };
}

export function exactNthRoot(q: BigRational, index: number): ExactValue | null {
  if (!Number.isInteger(index) || index < 2) {
    throw new CasioError('Argument ERROR');
  }
  if (q.isNegative() && index % 2 === 0) {
    throw new CasioError('Math ERROR', 'Even root of negative number');
  }
  if (q.isZero()) return exactFromInt(0);
  if (index === 2) {
    const s = SurdSum.fromRational(q).sqrt();
    return s ? { kind: 'surd', value: s } : null;
  }

  const sign = q.isNegative() ? -1n : 1n;
  const absQ = q.abs();
  // Rationalize (num / den)^(1/k) = (num * den^(k-1))^(1/k) / den
  const numEx = extractNthPower(absQ.num, index);
  const denEx = extractNthPower(absQ.den, index);

  // If denEx.inside === 1n, denominator is already rational!
  if (denEx.inside === 1n) {
    const coeff = new BigRational(sign * numEx.outside, denEx.outside);
    if (numEx.inside === 1n) {
      return exactFromRational(coeff);
    }
    return { kind: 'nthRadical', coeff, index, radicand: numEx.inside };
  }

  const expandedInside = numEx.inside * denEx.inside ** BigInt(index - 1);
  const finalEx = extractNthPower(expandedInside, index);
  const coeff = new BigRational(sign * numEx.outside * finalEx.outside, denEx.outside * denEx.inside);
  if (finalEx.inside === 1n) {
    return exactFromRational(coeff);
  }
  return { kind: 'nthRadical', coeff, index, radicand: finalEx.inside };
}

export function isCasioExactDisplayable(val: ExactValue): boolean {
  switch (val.kind) {
    case 'surd':
      return val.value.isCompact();
    case 'piMultiple':
      return val.coeff.isCompact();
    case 'nthRadical':
      return (
        val.radicand <= 1_000_000n &&
        val.coeff.den <= 1_000_000n &&
        absBigInt(val.coeff.num) <= 1_000_000_000n
      );
    case 'complex':
      return val.re.isCompact() && val.im.isCompact();
  }
}

export function exactValueToDecimal(val: ExactValue): Decimal {
  switch (val.kind) {
    case 'surd':
      return val.value.toDecimal();
    case 'piMultiple': {
      const pi = Decimal.acos(-1);
      return val.coeff.toDecimal().mul(pi);
    }
    case 'nthRadical': {
      const r = new Decimal(val.radicand.toString()).pow(new Decimal(1).div(val.index));
      return val.coeff.toDecimal().mul(r);
    }
    case 'complex':
      return val.re.toDecimal();
  }
}

export function exactValueToLatex(val: ExactValue, mixed = false): string {
  switch (val.kind) {
    case 'surd':
      return val.value.toLatex(mixed);
    case 'piMultiple': {
      if (val.coeff.isZero()) return '0';
      const rat = val.coeff.asRational();
      if (rat) {
        if (rat.isOne()) return '\\pi';
        if (rat.isMinusOne()) return '-\\pi';
        if (rat.den === 1n) return `${rat.num.toString()}\\pi`;
        const sign = rat.num < 0n ? '-' : '';
        const absN = absBigInt(rat.num);
        const numPart = absN === 1n ? '\\pi' : `${absN.toString()}\\pi`;
        return `${sign}\\frac{${numPart}}{${rat.den.toString()}}`;
      }
      if (val.coeff.termCount() === 1) {
        return `${val.coeff.toLatex(false)}\\pi`;
      }
      return `\\left(${val.coeff.toLatex(false)}\\right)\\pi`;
    }
    case 'nthRadical': {
      const radLatex = `\\sqrt[${val.index}]{${val.radicand.toString()}}`;
      const c = val.coeff;
      if (c.isOne()) return radLatex;
      if (c.isMinusOne()) return `-${radLatex}`;
      if (c.den === 1n) return `${c.num.toString()}${radLatex}`;
      const sign = c.num < 0n ? '-' : '';
      const absN = absBigInt(c.num);
      const numPart = absN === 1n ? radLatex : `${absN.toString()}${radLatex}`;
      return `${sign}\\frac{${numPart}}{${c.den.toString()}}`;
    }
    case 'complex': {
      const reZero = val.re.isZero();
      const imZero = val.im.isZero();
      if (imZero) return val.re.toLatex(mixed);
      const imDecNeg = val.im.toDecimal().isNegative();
      const absIm = imDecNeg ? val.im.neg() : val.im;
      const imOne = absIm.equals(SurdSum.ONE);
      const imStr = imOne
        ? 'i'
        : absIm.termCount() > 1 && !absIm.toLatex(false).startsWith('\\frac')
          ? `\\left(${absIm.toLatex(false)}\\right)i`
          : `${absIm.toLatex(false)}i`;
      if (reZero) {
        return imDecNeg ? `-${imStr}` : imStr;
      }
      return `${val.re.toLatex(mixed)}${imDecNeg ? '-' : '+'}${imStr}`;
    }
  }
}

export function exactValueToPlain(val: ExactValue, mixed = false): string {
  switch (val.kind) {
    case 'surd':
      return val.value.toPlainString(mixed);
    case 'piMultiple': {
      if (val.coeff.isZero()) return '0';
      const rat = val.coeff.asRational();
      if (rat) {
        if (rat.isOne()) return 'π';
        if (rat.isMinusOne()) return '-π';
        if (rat.den === 1n) return `${rat.num.toString()}π`;
        if (rat.num === 1n) return `π/${rat.den.toString()}`;
        if (rat.num === -1n) return `-π/${rat.den.toString()}`;
        return `${rat.num.toString()}π/${rat.den.toString()}`;
      }
      return `(${val.coeff.toPlainString(false)})π`;
    }
    case 'nthRadical': {
      const prefix = val.index === 3 ? '³√' : `${val.index}√`;
      const rad = `${prefix}(${val.radicand.toString()})`;
      const c = val.coeff;
      if (c.isOne()) return rad;
      if (c.isMinusOne()) return `-${rad}`;
      if (c.den === 1n) return `${c.num.toString()}${rad}`;
      return `${c.num.toString()}${rad}/${c.den.toString()}`;
    }
    case 'complex': {
      const reZero = val.re.isZero();
      const imZero = val.im.isZero();
      if (imZero) return val.re.toPlainString(mixed);
      const imDecNeg = val.im.toDecimal().isNegative();
      const absIm = imDecNeg ? val.im.neg() : val.im;
      const imOne = absIm.equals(SurdSum.ONE);
      const imStr = imOne
        ? 'i'
        : absIm.termCount() > 1
          ? `(${absIm.toPlainString(false)})i`
          : `${absIm.toPlainString(false)}i`;
      if (reZero) return imDecNeg ? `-${imStr}` : imStr;
      return `${val.re.toPlainString(mixed)} ${imDecNeg ? '-' : '+'} ${imStr}`;
    }
  }
}

export function addExact(a: ExactValue, b: ExactValue): ExactValue | null {
  if (a.kind === 'surd' && b.kind === 'surd') {
    return { kind: 'surd', value: a.value.add(b.value) };
  }
  if (a.kind === 'piMultiple' && b.kind === 'piMultiple') {
    const sum = a.coeff.add(b.coeff);
    if (sum.isZero()) return exactFromInt(0);
    return { kind: 'piMultiple', coeff: sum };
  }
  if (a.kind === 'piMultiple' && b.kind === 'surd' && b.value.isZero()) return a;
  if (b.kind === 'piMultiple' && a.kind === 'surd' && a.value.isZero()) return b;
  if (a.kind === 'nthRadical' && b.kind === 'nthRadical') {
    if (a.index === b.index && a.radicand === b.radicand) {
      const coeff = a.coeff.add(b.coeff);
      if (coeff.isZero()) return exactFromInt(0);
      return { kind: 'nthRadical', coeff, index: a.index, radicand: a.radicand };
    }
  }
  if (a.kind === 'nthRadical' && b.kind === 'surd' && b.value.isZero()) return a;
  if (b.kind === 'nthRadical' && a.kind === 'surd' && a.value.isZero()) return b;
  return null;
}

export function negExact(a: ExactValue): ExactValue {
  switch (a.kind) {
    case 'surd':
      return { kind: 'surd', value: a.value.neg() };
    case 'piMultiple':
      return { kind: 'piMultiple', coeff: a.coeff.neg() };
    case 'nthRadical':
      return { kind: 'nthRadical', coeff: a.coeff.neg(), index: a.index, radicand: a.radicand };
    case 'complex':
      return { kind: 'complex', re: a.re.neg(), im: a.im.neg() };
  }
}

export function subExact(a: ExactValue, b: ExactValue): ExactValue | null {
  return addExact(a, negExact(b));
}

export function mulExact(a: ExactValue, b: ExactValue): ExactValue | null {
  if (a.kind === 'surd' && a.value.isZero()) return exactFromInt(0);
  if (b.kind === 'surd' && b.value.isZero()) return exactFromInt(0);

  if (a.kind === 'surd' && b.kind === 'surd') {
    return { kind: 'surd', value: a.value.mul(b.value) };
  }
  if (a.kind === 'piMultiple' && b.kind === 'surd') {
    const prod = a.coeff.mul(b.value);
    if (prod.isZero()) return exactFromInt(0);
    return { kind: 'piMultiple', coeff: prod };
  }
  if (a.kind === 'surd' && b.kind === 'piMultiple') {
    const prod = b.coeff.mul(a.value);
    if (prod.isZero()) return exactFromInt(0);
    return { kind: 'piMultiple', coeff: prod };
  }
  if (a.kind === 'nthRadical' && b.kind === 'surd') {
    const r = b.value.asRational();
    if (!r) return null;
    const coeff = a.coeff.mul(r);
    if (coeff.isZero()) return exactFromInt(0);
    return { kind: 'nthRadical', coeff, index: a.index, radicand: a.radicand };
  }
  if (a.kind === 'surd' && b.kind === 'nthRadical') {
    const r = a.value.asRational();
    if (!r) return null;
    const coeff = b.coeff.mul(r);
    if (coeff.isZero()) return exactFromInt(0);
    return { kind: 'nthRadical', coeff, index: b.index, radicand: b.radicand };
  }
  if (a.kind === 'nthRadical' && b.kind === 'nthRadical' && a.index === b.index) {
    const rawRad = a.radicand * b.radicand;
    const ex = extractNthPower(rawRad, a.index);
    const coeff = a.coeff.mul(b.coeff).mul(BigRational.fromInt(ex.outside));
    if (ex.inside === 1n) return exactFromRational(coeff);
    return { kind: 'nthRadical', coeff, index: a.index, radicand: ex.inside };
  }
  return null;
}

export function divExact(a: ExactValue, b: ExactValue): ExactValue | null {
  if (b.kind === 'surd' && b.value.isZero()) {
    throw new CasioError('Math ERROR', 'Division by zero');
  }
  if (a.kind === 'surd' && a.value.isZero()) return exactFromInt(0);

  if (a.kind === 'surd' && b.kind === 'surd') {
    const q = a.value.div(b.value);
    return q ? { kind: 'surd', value: q } : null;
  }
  if (a.kind === 'piMultiple' && b.kind === 'surd') {
    const q = a.coeff.div(b.value);
    return q ? { kind: 'piMultiple', coeff: q } : null;
  }
  if (a.kind === 'piMultiple' && b.kind === 'piMultiple') {
    if (b.coeff.isZero()) throw new CasioError('Math ERROR', 'Division by zero');
    const q = a.coeff.div(b.coeff);
    return q ? { kind: 'surd', value: q } : null;
  }
  if (a.kind === 'nthRadical' && b.kind === 'surd') {
    const r = b.value.asRational();
    if (!r) return null;
    return { kind: 'nthRadical', coeff: a.coeff.div(r), index: a.index, radicand: a.radicand };
  }
  return null;
}
