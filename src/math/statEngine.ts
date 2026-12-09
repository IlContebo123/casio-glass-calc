import Decimal from 'decimal.js';
import { CasioError } from './errors';
import type { StatSymbolName, UnaryFnName } from './casioParser';
import type { StatSnapshot, StatType } from './types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export interface StatMetrics {
  n: Decimal;
  sumX: Decimal;
  sumX2: Decimal;
  sumX3: Decimal;
  sumX4: Decimal;
  sumY: Decimal;
  sumY2: Decimal;
  sumXY: Decimal;
  sumX2Y: Decimal;
  meanX: Decimal;
  popStdX: Decimal;
  sampStdX: Decimal | null;
  meanY: Decimal;
  popStdY: Decimal;
  sampStdY: Decimal | null;
  minX: Decimal;
  maxX: Decimal;
  q1: Decimal;
  med: Decimal;
  q3: Decimal;
  minY: Decimal;
  maxY: Decimal;
  regA: Decimal | null;
  regB: Decimal | null;
  regC: Decimal | null;
  regR: Decimal | null;
}

function parseStatCell(raw: string): Decimal | null {
  const s = raw.trim();
  if (!s) return null;
  try {
    return new Decimal(s);
  } catch {
    throw new CasioError('Syntax ERROR', `Invalid STAT cell: ${raw}`);
  }
}

/**
 * High-precision standard normal CDF Phi(z) using Decimal.js Taylor series / continued fraction.
 */
export function normalCdf(z: Decimal): Decimal {
  if (z.isZero()) return new Decimal('0.5');
  const absZ = z.abs();
  if (absZ.gt(12)) {
    return z.isNegative() ? new Decimal(0) : new Decimal(1);
  }

  const pi = Decimal.acos(-1);
  const invSqrt2Pi = new Decimal(1).div(pi.mul(2).sqrt());
  const phi = invSqrt2Pi.mul(absZ.pow(2).div(-2).exp());

  let q: Decimal;
  if (absZ.lte(5)) {
    // Power series for Phi(x) - 0.5 = phi(x) * sum_{k=0..} x^(2k+1) / (1*3*5*...*(2k+1))
    let term = absZ;
    let sum = term;
    const z2 = absZ.pow(2);
    for (let k = 1; k < 120; k++) {
      term = term.mul(z2).div(2 * k + 1);
      sum = sum.plus(term);
      if (term.abs().lt('1e-36')) break;
    }
    const halfPlus = new Decimal('0.5').plus(phi.mul(sum));
    return z.isNegative() ? new Decimal(1).minus(halfPlus) : halfPlus;
  }

  // Continued fraction for upper tail Q_tail(x) = phi(x) / (x + 1/(x + 2/(x + 3/...)))
  let b = new Decimal(0);
  for (let k = 60; k >= 1; k--) {
    b = new Decimal(k).div(absZ.plus(b));
  }
  q = phi.div(absZ.plus(b));
  return z.isNegative() ? q : new Decimal(1).minus(q);
}

function weightedMedian(pairs: Array<{ value: Decimal; weight: Decimal }>): Decimal {
  const sorted = [...pairs].sort((a, b) => a.value.cmp(b.value));
  const total = sorted.reduce((acc, p) => acc.plus(p.weight), new Decimal(0));
  if (total.lte(0)) throw new CasioError('Math ERROR', 'Empty STAT data');

  // Exact integer frequency expansion if total <= 10000 and all integer weights, matching Casio textbook quartiles
  const allInt = sorted.every((p) => p.weight.isInteger());
  if (allInt && total.lte(10000)) {
    const arr: Decimal[] = [];
    for (const p of sorted) {
      const w = p.weight.toNumber();
      for (let i = 0; i < w; i++) arr.push(p.value);
    }
    const len = arr.length;
    const mid = Math.floor(len / 2);
    if (len % 2 === 1) return arr[mid];
    return arr[mid - 1].plus(arr[mid]).div(2);
  }

  const half = total.div(2);
  let cum = new Decimal(0);
  for (let i = 0; i < sorted.length; i++) {
    cum = cum.plus(sorted[i].weight);
    if (cum.gt(half)) return sorted[i].value;
    if (cum.eq(half) && i + 1 < sorted.length) {
      return sorted[i].value.plus(sorted[i + 1].value).div(2);
    }
  }
  return sorted[sorted.length - 1].value;
}

function computeQuartiles(pairs: Array<{ value: Decimal; weight: Decimal }>): {
  q1: Decimal;
  med: Decimal;
  q3: Decimal;
} {
  const sorted = [...pairs].sort((a, b) => a.value.cmp(b.value));
  const total = sorted.reduce((acc, p) => acc.plus(p.weight), new Decimal(0));
  if (total.lte(0)) throw new CasioError('Math ERROR', 'Empty STAT data');

  const allInt = sorted.every((p) => p.weight.isInteger());
  if (allInt && total.lte(10000)) {
    const arr: Decimal[] = [];
    for (const p of sorted) {
      const w = p.weight.toNumber();
      for (let i = 0; i < w; i++) arr.push(p.value);
    }
    const len = arr.length;
    if (len === 1) return { q1: arr[0], med: arr[0], q3: arr[0] };
    const medOf = (slice: Decimal[]): Decimal => {
      const m = Math.floor(slice.length / 2);
      return slice.length % 2 === 1 ? slice[m] : slice[m - 1].plus(slice[m]).div(2);
    };
    const med = medOf(arr);
    const half = Math.floor(len / 2);
    const lower = arr.slice(0, half);
    const upper = len % 2 === 0 ? arr.slice(half) : arr.slice(half + 1);
    return {
      q1: lower.length > 0 ? medOf(lower) : arr[0],
      med,
      q3: upper.length > 0 ? medOf(upper) : arr[len - 1],
    };
  }

  const med = weightedMedian(sorted);
  const lower = sorted.filter((p) => p.value.lt(med));
  const upper = sorted.filter((p) => p.value.gt(med));
  return {
    q1: lower.length > 0 ? weightedMedian(lower) : sorted[0].value,
    med,
    q3: upper.length > 0 ? weightedMedian(upper) : sorted[sorted.length - 1].value,
  };
}

function solve3x3Decimal(A: Decimal[][], b: Decimal[]): Decimal[] | null {
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let r = col + 1; r < 3; r++) {
      if (M[r][col].abs().gt(M[pivot][col].abs())) pivot = r;
    }
    if (M[pivot][col].abs().lt('1e-30')) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const pv = M[col][col];
    for (let j = col; j <= 3; j++) M[col][j] = M[col][j].div(pv);
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let j = col; j <= 3; j++) M[r][j] = M[r][j].minus(f.mul(M[col][j]));
    }
  }
  return [M[0][3], M[1][3], M[2][3]];
}

export function computeStatMetrics(stat: StatSnapshot): StatMetrics {
  const isOneVar = stat.type === 1;
  const entries: Array<{ x: Decimal; y: Decimal; w: Decimal }> = [];

  for (const row of stat.rows) {
    const xVal = parseStatCell(row.x);
    if (xVal === null) continue;
    const yVal = isOneVar ? new Decimal(0) : parseStatCell(row.y) ?? new Decimal(0);
    let wVal = new Decimal(1);
    if (stat.freqEnabled) {
      const parsedW = parseStatCell(row.freq);
      wVal = parsedW === null ? new Decimal(1) : parsedW;
      if (wVal.isNegative()) throw new CasioError('Math ERROR', 'Negative frequency');
      if (wVal.isZero()) continue;
    }
    entries.push({ x: xVal, y: yVal, w: wVal });
  }

  if (entries.length === 0) {
    throw new CasioError('Math ERROR', 'No STAT data entered');
  }

  let n = new Decimal(0);
  let sumX = new Decimal(0);
  let sumX2 = new Decimal(0);
  let sumX3 = new Decimal(0);
  let sumX4 = new Decimal(0);
  let sumY = new Decimal(0);
  let sumY2 = new Decimal(0);
  let sumXY = new Decimal(0);
  let sumX2Y = new Decimal(0);
  let minX = entries[0].x;
  let maxX = entries[0].x;
  let minY = entries[0].y;
  let maxY = entries[0].y;

  for (const e of entries) {
    n = n.plus(e.w);
    const x2 = e.x.pow(2);
    const x3 = x2.mul(e.x);
    const x4 = x2.pow(2);
    sumX = sumX.plus(e.x.mul(e.w));
    sumX2 = sumX2.plus(x2.mul(e.w));
    sumX3 = sumX3.plus(x3.mul(e.w));
    sumX4 = sumX4.plus(x4.mul(e.w));
    sumY = sumY.plus(e.y.mul(e.w));
    sumY2 = sumY2.plus(e.y.pow(2).mul(e.w));
    sumXY = sumXY.plus(e.x.mul(e.y).mul(e.w));
    sumX2Y = sumX2Y.plus(x2.mul(e.y).mul(e.w));
    if (e.x.lt(minX)) minX = e.x;
    if (e.x.gt(maxX)) maxX = e.x;
    if (e.y.lt(minY)) minY = e.y;
    if (e.y.gt(maxY)) maxY = e.y;
  }

  const meanX = sumX.div(n);
  const meanY = sumY.div(n);

  let ssX = new Decimal(0);
  let ssY = new Decimal(0);
  for (const e of entries) {
    ssX = ssX.plus(e.x.minus(meanX).pow(2).mul(e.w));
    ssY = ssY.plus(e.y.minus(meanY).pow(2).mul(e.w));
  }

  const popStdX = ssX.div(n).sqrt();
  const sampStdX = n.gt(1) ? ssX.div(n.minus(1)).sqrt() : null;
  const popStdY = ssY.div(n).sqrt();
  const sampStdY = n.gt(1) ? ssY.div(n.minus(1)).sqrt() : null;

  const { q1, med, q3 } = computeQuartiles(entries.map((e) => ({ value: e.x, weight: e.w })));

  let regA: Decimal | null = null;
  let regB: Decimal | null = null;
  let regC: Decimal | null = null;
  let regR: Decimal | null = null;

  if (!isOneVar) {
    if (stat.type === 3) {
      // Quadratic: y = A + B*x + C*x^2
      const sol = solve3x3Decimal(
        [
          [n, sumX, sumX2],
          [sumX, sumX2, sumX3],
          [sumX2, sumX3, sumX4],
        ],
        [sumY, sumXY, sumX2Y],
      );
      if (sol) {
        regA = sol[0];
        regB = sol[1];
        regC = sol[2];
      }
    } else {
      // Transformed 2-var linear regressions
      const tx = (x: Decimal): Decimal => {
        if (stat.type === 4 || stat.type === 7) {
          if (x.lte(0)) throw new CasioError('Math ERROR', 'Log/Power regression requires x > 0');
          return Decimal.ln(x);
        }
        if (stat.type === 8) {
          if (x.isZero()) throw new CasioError('Math ERROR', 'Inverse regression requires x ≠ 0');
          return new Decimal(1).div(x);
        }
        return x;
      };
      const ty = (y: Decimal): Decimal => {
        if (stat.type === 5 || stat.type === 6 || stat.type === 7) {
          if (y.lte(0)) throw new CasioError('Math ERROR', 'Exp/Power regression requires y > 0');
          return Decimal.ln(y);
        }
        return y;
      };

      let sU = new Decimal(0);
      let sU2 = new Decimal(0);
      let sV = new Decimal(0);
      let sV2 = new Decimal(0);
      let sUV = new Decimal(0);
      for (const e of entries) {
        const u = tx(e.x);
        const v = ty(e.y);
        sU = sU.plus(u.mul(e.w));
        sU2 = sU2.plus(u.pow(2).mul(e.w));
        sV = sV.plus(v.mul(e.w));
        sV2 = sV2.plus(v.pow(2).mul(e.w));
        sUV = sUV.plus(u.mul(v).mul(e.w));
      }

      const denomU = n.mul(sU2).minus(sU.pow(2));
      const denomV = n.mul(sV2).minus(sV.pow(2));
      const numUV = n.mul(sUV).minus(sU.mul(sV));

      if (!denomU.isZero()) {
        const bPrime = numUV.div(denomU);
        const aPrime = sV.minus(bPrime.mul(sU)).div(n);
        if (stat.type === 5 || stat.type === 7) {
          regA = aPrime.exp();
          regB = bPrime;
        } else if (stat.type === 6) {
          regA = aPrime.exp();
          regB = bPrime.exp();
        } else {
          regA = aPrime;
          regB = bPrime;
        }
        if (denomU.gt(0) && denomV.gt(0)) {
          regR = numUV.div(denomU.mul(denomV).sqrt());
        }
      }
    }
  }

  return {
    n,
    sumX,
    sumX2,
    sumX3,
    sumX4,
    sumY,
    sumY2,
    sumXY,
    sumX2Y,
    meanX,
    popStdX,
    sampStdX,
    meanY,
    popStdY,
    sampStdY,
    minX,
    maxX,
    q1,
    med,
    q3,
    minY,
    maxY,
    regA,
    regB,
    regC,
    regR,
  };
}

export function evalStatSymbol(stat: StatSnapshot, symbol: StatSymbolName): Decimal {
  const m = computeStatMetrics(stat);
  switch (symbol) {
    case 'n':
      return m.n;
    case 'meanX':
      return m.meanX;
    case 'popStdX':
      return m.popStdX;
    case 'sampStdX':
      if (!m.sampStdX) throw new CasioError('Math ERROR', 'n <= 1 for sx');
      return m.sampStdX;
    case 'meanY':
      return m.meanY;
    case 'popStdY':
      return m.popStdY;
    case 'sampStdY':
      if (!m.sampStdY) throw new CasioError('Math ERROR', 'n <= 1 for sy');
      return m.sampStdY;
    case 'sumX':
      return m.sumX;
    case 'sumX2':
      return m.sumX2;
    case 'sumY':
      return m.sumY;
    case 'sumY2':
      return m.sumY2;
    case 'sumXY':
      return m.sumXY;
    case 'sumX3':
      return m.sumX3;
    case 'sumX2Y':
      return m.sumX2Y;
    case 'sumX4':
      return m.sumX4;
    case 'minX':
      return m.minX;
    case 'maxX':
      return m.maxX;
    case 'q1':
      return m.q1;
    case 'med':
      return m.med;
    case 'q3':
      return m.q3;
    case 'minY':
      return m.minY;
    case 'maxY':
      return m.maxY;
    case 'regA':
      if (!m.regA) throw new CasioError('Math ERROR', 'Regression A undefined');
      return m.regA;
    case 'regB':
      if (!m.regB) throw new CasioError('Math ERROR', 'Regression B undefined');
      return m.regB;
    case 'regC':
      if (!m.regC) throw new CasioError('Math ERROR', 'Regression C undefined');
      return m.regC;
    case 'regR':
      if (!m.regR) throw new CasioError('Math ERROR', 'Correlation r undefined');
      return m.regR;
  }
}

export function evalStatEstimator(
  stat: StatSnapshot,
  fn: Extract<
    UnaryFnName,
    'statP' | 'statQ' | 'statR' | 'statToT' | 'statXHat' | 'statXHat1' | 'statXHat2' | 'statYHat'
  >,
  arg: Decimal,
): Decimal {
  if (fn === 'statP') return normalCdf(arg);
  if (fn === 'statQ') return normalCdf(arg).minus('0.5');
  if (fn === 'statR') return new Decimal(1).minus(normalCdf(arg));

  const m = computeStatMetrics(stat);
  if (fn === 'statToT') {
    if (m.popStdX.isZero()) throw new CasioError('Math ERROR', 'σx = 0');
    return arg.minus(m.meanX).div(m.popStdX);
  }

  if (stat.type === 1) throw new CasioError('Syntax ERROR', 'Regression only in 2-VAR STAT');

  if (fn === 'statYHat') {
    if (!m.regA || !m.regB) throw new CasioError('Math ERROR', 'Regression undefined');
    const A = m.regA;
    const B = m.regB;
    switch (stat.type as StatType) {
      case 2:
        return A.plus(B.mul(arg));
      case 3:
        if (!m.regC) throw new CasioError('Math ERROR');
        return A.plus(B.mul(arg)).plus(m.regC.mul(arg.pow(2)));
      case 4:
        if (arg.lte(0)) throw new CasioError('Math ERROR');
        return A.plus(B.mul(Decimal.ln(arg)));
      case 5:
        return A.mul(B.mul(arg).exp());
      case 6:
        if (B.lte(0)) throw new CasioError('Math ERROR');
        return A.mul(B.pow(arg));
      case 7:
        if (arg.lte(0)) throw new CasioError('Math ERROR');
        return A.mul(arg.pow(B));
      case 8:
        if (arg.isZero()) throw new CasioError('Math ERROR');
        return A.plus(B.div(arg));
    }
  }

  // statXHat, statXHat1, statXHat2
  if (stat.type === 3) {
    if (!m.regA || !m.regB || !m.regC) throw new CasioError('Math ERROR');
    if (m.regC.isZero()) {
      if (m.regB.isZero()) throw new CasioError('Math ERROR');
      return arg.minus(m.regA).div(m.regB);
    }
    const disc = m.regB.pow(2).minus(m.regC.mul(4).mul(m.regA.minus(arg)));
    if (disc.isNegative()) throw new CasioError('Math ERROR', 'No real x̂');
    const s = disc.sqrt();
    const denom = m.regC.mul(2);
    if (fn === 'statXHat2') {
      return m.regB.neg().minus(s).div(denom);
    }
    return m.regB.neg().plus(s).div(denom);
  }

  if (!m.regA || !m.regB) throw new CasioError('Math ERROR');
  const A = m.regA;
  const B = m.regB;
  switch (stat.type) {
    case 2:
      if (B.isZero()) throw new CasioError('Math ERROR');
      return arg.minus(A).div(B);
    case 4:
      if (B.isZero()) throw new CasioError('Math ERROR');
      return arg.minus(A).div(B).exp();
    case 5:
      if (arg.lte(0) || A.lte(0) || B.isZero()) throw new CasioError('Math ERROR');
      return Decimal.ln(arg.div(A)).div(B);
    case 6:
      if (arg.lte(0) || A.lte(0) || B.lte(0) || B.eq(1)) throw new CasioError('Math ERROR');
      return Decimal.ln(arg.div(A)).div(Decimal.ln(B));
    case 7:
      if (arg.lte(0) || A.lte(0) || B.isZero()) throw new CasioError('Math ERROR');
      return Decimal.ln(arg.div(A)).div(B).exp();
    case 8:
      if (arg.eq(A) || B.isZero()) throw new CasioError('Math ERROR');
      return B.div(arg.minus(A));
    default:
      throw new CasioError('Math ERROR');
  }
}
