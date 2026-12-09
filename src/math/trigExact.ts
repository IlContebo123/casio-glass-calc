import Decimal from 'decimal.js';
import { CasioError } from './errors';
import { BigRational } from './rational';
import { ExactValue, SurdSum, exactFromInt } from './surd';
import type { AngleUnit } from './types';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

const SQRT2 = SurdSum.fromInt(2).sqrt()!;
const SQRT3 = SurdSum.fromInt(3).sqrt()!;
const SQRT5 = SurdSum.fromInt(5).sqrt()!;
const SQRT6 = SurdSum.fromInt(6).sqrt()!;
const SQRT10 = SurdSum.fromInt(10).sqrt()!;

const HALF = BigRational.fromInt(1).div(BigRational.fromInt(2));
const QUARTER = BigRational.fromInt(1).div(BigRational.fromInt(4));
const THIRD = BigRational.fromInt(1).div(BigRational.fromInt(3));

// Exact sin(k * pi / 12) for k = 0..11 in [0, pi)
const SIN_PI_OVER_12: readonly SurdSum[] = [
  SurdSum.ZERO, // 0
  SQRT6.sub(SQRT2).scale(QUARTER), // pi/12 (15 deg)
  SurdSum.fromRational(HALF), // 2pi/12 = pi/6 (30 deg)
  SQRT2.scale(HALF), // 3pi/12 = pi/4 (45 deg)
  SQRT3.scale(HALF), // 4pi/12 = pi/3 (60 deg)
  SQRT6.add(SQRT2).scale(QUARTER), // 5pi/12 (75 deg)
  SurdSum.ONE, // 6pi/12 = pi/2 (90 deg)
  SQRT6.add(SQRT2).scale(QUARTER), // 7pi/12 (105 deg)
  SQRT3.scale(HALF), // 8pi/12 (120 deg)
  SQRT2.scale(HALF), // 9pi/12 (135 deg)
  SurdSum.fromRational(HALF), // 10pi/12 (150 deg)
  SQRT6.sub(SQRT2).scale(QUARTER), // 11pi/12 (165 deg)
];

// Additional exact values for sin(k * pi / 10) for k = 1,2,3,4 (18, 36, 54, 72 deg) where nested square root stays simple
// sin(pi/10) = (sqrt(5) - 1) / 4, sin(3pi/10) = (sqrt(5) + 1) / 4
const SIN_18 = SQRT5.sub(SurdSum.ONE).scale(QUARTER);
const SIN_54 = SQRT5.add(SurdSum.ONE).scale(QUARTER);

// Inverse trig table keyed by SurdSum values in [0, 1] -> fraction of pi (k / d)
interface InvTrigEntry {
  value: SurdSum;
  piFraction: BigRational;
}

const ARCSIN_POS_TABLE: InvTrigEntry[] = [
  { value: SurdSum.ZERO, piFraction: BigRational.ZERO },
  { value: SQRT6.sub(SQRT2).scale(QUARTER), piFraction: new BigRational(1n, 12n) },
  { value: SQRT5.sub(SurdSum.ONE).scale(QUARTER), piFraction: new BigRational(1n, 10n) },
  { value: SurdSum.fromRational(HALF), piFraction: new BigRational(1n, 6n) },
  { value: SQRT2.scale(HALF), piFraction: new BigRational(1n, 4n) },
  { value: SQRT3.scale(HALF), piFraction: new BigRational(1n, 3n) },
  { value: SQRT5.add(SurdSum.ONE).scale(QUARTER), piFraction: new BigRational(3n, 10n) },
  { value: SQRT6.add(SQRT2).scale(QUARTER), piFraction: new BigRational(5n, 12n) },
  { value: SurdSum.ONE, piFraction: new BigRational(1n, 2n) },
];

const ARCTAN_POS_TABLE: InvTrigEntry[] = [
  { value: SurdSum.ZERO, piFraction: BigRational.ZERO },
  { value: SurdSum.fromInt(2).sub(SQRT3), piFraction: new BigRational(1n, 12n) },
  { value: SQRT3.scale(THIRD), piFraction: new BigRational(1n, 6n) },
  { value: SQRT2.sub(SurdSum.ONE), piFraction: new BigRational(1n, 8n) },
  { value: SurdSum.ONE, piFraction: new BigRational(1n, 4n) },
  { value: SQRT3, piFraction: new BigRational(1n, 3n) },
  { value: SQRT2.add(SurdSum.ONE), piFraction: new BigRational(3n, 8n) },
  { value: SurdSum.fromInt(2).add(SQRT3), piFraction: new BigRational(5n, 12n) },
];

// Keep references used without unused warnings
void SQRT10;

/**
 * Convert an ExactValue angle to an exact rational multiple `q` of `pi` (angle = q * pi) if possible.
 */
function angleExactPiFraction(angle: ExactValue, unit: AngleUnit): BigRational | null {
  if (angle.kind === 'surd') {
    const r = angle.value.asRational();
    if (!r) return null;
    if (r.isZero()) return BigRational.ZERO;
    if (unit === 'Deg') return r.div(BigRational.fromInt(180));
    if (unit === 'Gra') return r.div(BigRational.fromInt(200));
    return null; // non-zero rational in Rad is not a rational multiple of pi
  }
  if (angle.kind === 'piMultiple') {
    if (unit === 'Rad') {
      return angle.coeff.asRational();
    }
    return null;
  }
  return null;
}

function exactSinFromPiFraction(q: BigRational): SurdSum | null {
  // Reduce q modulo 2 into [0, 2)
  const two = BigRational.fromInt(2);
  let kMod = q.num % (2n * q.den);
  if (kMod < 0n) kMod += 2n * q.den;
  const reduced = new BigRational(kMod, q.den); // in [0, 2)
  let sign: 1 | -1 = 1;
  let frac = reduced;
  if (frac.compare(BigRational.ONE) >= 0) {
    sign = -1;
    frac = frac.sub(BigRational.ONE);
  }
  // frac is in [0, 1) representing sin(frac * pi) * sign
  if (12n % frac.den === 0n) {
    const idx = Number((frac.num * 12n) / frac.den);
    const val = SIN_PI_OVER_12[idx];
    return sign < 0 ? val.neg() : val;
  }
  if (frac.den === 10n || frac.den === 5n) {
    const idx10 = Number((frac.num * 10n) / frac.den);
    if (idx10 === 1 || idx10 === 9) return sign < 0 ? SIN_18.neg() : SIN_18;
    if (idx10 === 3 || idx10 === 7) return sign < 0 ? SIN_54.neg() : SIN_54;
  }
  void two;
  return null;
}

export function exactTrig(
  fn: 'sin' | 'cos' | 'tan',
  angle: ExactValue,
  unit: AngleUnit,
): ExactValue | null {
  const q = angleExactPiFraction(angle, unit);
  if (!q) return null;

  if (fn === 'sin') {
    const s = exactSinFromPiFraction(q);
    return s ? { kind: 'surd', value: s } : null;
  }
  if (fn === 'cos') {
    const shifted = q.add(HALF);
    const c = exactSinFromPiFraction(shifted);
    return c ? { kind: 'surd', value: c } : null;
  }
  // tan(q * pi)
  const s = exactSinFromPiFraction(q);
  const c = exactSinFromPiFraction(q.add(HALF));
  if (!s || !c) return null;
  if (c.isZero()) {
    throw new CasioError('Math ERROR', 'Tangent undefined at odd multiple of 90°');
  }
  const t = s.div(c);
  return t ? { kind: 'surd', value: t } : null;
}

function piFractionToAngleExact(piFrac: BigRational, unit: AngleUnit): ExactValue {
  if (piFrac.isZero()) return exactFromInt(0);
  if (unit === 'Deg') {
    return { kind: 'surd', value: SurdSum.fromRational(piFrac.mul(BigRational.fromInt(180))) };
  }
  if (unit === 'Gra') {
    return { kind: 'surd', value: SurdSum.fromRational(piFrac.mul(BigRational.fromInt(200))) };
  }
  return { kind: 'piMultiple', coeff: SurdSum.fromRational(piFrac) };
}

export function exactInverseTrig(
  fn: 'asin' | 'acos' | 'atan',
  arg: ExactValue,
  unit: AngleUnit,
): ExactValue | null {
  if (arg.kind !== 'surd') return null;
  const s = arg.value;

  if (fn === 'asin' || fn === 'acos') {
    const dec = s.toDecimal();
    if (dec.abs().gt(1)) {
      throw new CasioError('Math ERROR', 'Inverse trig domain error (|x| > 1)');
    }
    const isNeg = dec.isNegative();
    const absS = isNeg ? s.neg() : s;
    for (const entry of ARCSIN_POS_TABLE) {
      if (absS.equals(entry.value)) {
        const asinFrac = isNeg ? entry.piFraction.neg() : entry.piFraction;
        if (fn === 'asin') {
          return piFractionToAngleExact(asinFrac, unit);
        }
        const acosFrac = HALF.sub(asinFrac);
        return piFractionToAngleExact(acosFrac, unit);
      }
    }
    return null;
  }

  // atan
  const dec = s.toDecimal();
  const isNeg = dec.isNegative();
  const absS = isNeg ? s.neg() : s;
  for (const entry of ARCTAN_POS_TABLE) {
    if (absS.equals(entry.value)) {
      const frac = isNeg ? entry.piFraction.neg() : entry.piFraction;
      return piFractionToAngleExact(frac, unit);
    }
  }
  return null;
}

export function getPiDecimal(): Decimal {
  return Decimal.acos(-1);
}

export function toRadiansDecimal(value: Decimal, unit: AngleUnit): Decimal {
  if (unit === 'Rad') return value;
  const pi = getPiDecimal();
  if (unit === 'Deg') return value.mul(pi).div(180);
  return value.mul(pi).div(200);
}

export function fromRadiansDecimal(radians: Decimal, unit: AngleUnit): Decimal {
  if (unit === 'Rad') return radians;
  const pi = getPiDecimal();
  if (unit === 'Deg') return radians.mul(180).div(pi);
  return radians.mul(200).div(pi);
}

export function decimalTrig(
  fn: 'sin' | 'cos' | 'tan',
  angle: Decimal,
  unit: AngleUnit,
): Decimal {
  // Check exact pole for tan in Deg/Gra
  if (fn === 'tan') {
    if (unit === 'Deg') {
      const mod = angle.mod(180);
      if (mod.abs().eq(90)) throw new CasioError('Math ERROR', 'tan(90°) is undefined');
    } else if (unit === 'Gra') {
      const mod = angle.mod(200);
      if (mod.abs().eq(100)) throw new CasioError('Math ERROR', 'tan(100 grad) is undefined');
    }
  }
  // Exact zero-crossing reduction for Deg/Gra multiples
  if (unit === 'Deg') {
    const m360 = angle.mod(360);
    const norm = m360.isNegative() ? m360.plus(360) : m360;
    if (fn === 'sin') {
      if (norm.eq(0) || norm.eq(180)) return new Decimal(0);
      if (norm.eq(30) || norm.eq(150)) return new Decimal('0.5');
      if (norm.eq(210) || norm.eq(330)) return new Decimal('-0.5');
      if (norm.eq(90)) return new Decimal(1);
      if (norm.eq(270)) return new Decimal(-1);
    }
    if (fn === 'cos') {
      if (norm.eq(90) || norm.eq(270)) return new Decimal(0);
      if (norm.eq(60) || norm.eq(300)) return new Decimal('0.5');
      if (norm.eq(120) || norm.eq(240)) return new Decimal('-0.5');
      if (norm.eq(0)) return new Decimal(1);
      if (norm.eq(180)) return new Decimal(-1);
    }
    if (fn === 'tan') {
      if (norm.eq(0) || norm.eq(180)) return new Decimal(0);
      if (norm.eq(45) || norm.eq(225)) return new Decimal(1);
      if (norm.eq(135) || norm.eq(315)) return new Decimal(-1);
    }
  }

  const rad = toRadiansDecimal(angle, unit);
  if (fn === 'sin') return Decimal.sin(rad);
  if (fn === 'cos') return Decimal.cos(rad);
  const c = Decimal.cos(rad);
  if (c.abs().lt('1e-35')) {
    throw new CasioError('Math ERROR', 'tan pole');
  }
  return Decimal.sin(rad).div(c);
}

export function decimalInverseTrig(
  fn: 'asin' | 'acos' | 'atan',
  x: Decimal,
  unit: AngleUnit,
): Decimal {
  if ((fn === 'asin' || fn === 'acos') && x.abs().gt(1)) {
    throw new CasioError('Math ERROR', 'Inverse trig argument out of [-1, 1]');
  }
  let rad: Decimal;
  if (fn === 'asin') rad = Decimal.asin(x);
  else if (fn === 'acos') rad = Decimal.acos(x);
  else rad = Decimal.atan(x);
  return fromRadiansDecimal(rad, unit);
}
