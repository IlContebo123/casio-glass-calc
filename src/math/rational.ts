import Decimal from 'decimal.js';
import { CasioError } from './errors';

export interface MixedParts {
  sign: 1 | -1;
  whole: bigint;
  remNum: bigint;
  den: bigint;
}

export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export function lcmBigInt(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  const x = a < 0n ? -a : a;
  const y = b < 0n ? -b : b;
  return (x / gcdBigInt(x, y)) * y;
}

export function absBigInt(a: bigint): bigint {
  return a < 0n ? -a : a;
}

/**
 * Exact arbitrary-precision rational arithmetic backed by BigInt.
 * Denominator is always strictly positive and reduced by gcd(|num|, den).
 */
export class BigRational {
  readonly num: bigint;
  readonly den: bigint;

  static readonly ZERO = new BigRational(0n, 1n);
  static readonly ONE = new BigRational(1n, 1n);
  static readonly MINUS_ONE = new BigRational(-1n, 1n);

  constructor(num: bigint, den: bigint = 1n) {
    if (den === 0n) {
      throw new CasioError('Math ERROR', 'Division by zero');
    }
    if (num === 0n) {
      this.num = 0n;
      this.den = 1n;
      return;
    }
    let n = num;
    let d = den;
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcdBigInt(n, d);
    this.num = n / g;
    this.den = d / g;
  }

  static fromInt(n: number | bigint): BigRational {
    if (typeof n === 'bigint') return new BigRational(n, 1n);
    if (!Number.isFinite(n) || !Number.isInteger(n)) {
      throw new CasioError('Math ERROR', 'Non-integer rational input');
    }
    return new BigRational(BigInt(n), 1n);
  }

  /**
   * Parse decimal/scientific notation strings deterministically without passing through IEEE-754 float.
   * Examples: "0.1", "-12.345", "3.5e-4", ".25"
   */
  static fromDecimalString(raw: string): BigRational {
    const cleaned = raw.trim().replace(/\s+/g, '');
    const m = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(cleaned);
    if (!m) {
      throw new CasioError('Syntax ERROR', `Invalid numeric literal: ${raw}`);
    }
    const sign = m[1] === '-' ? -1n : 1n;
    const intPart = m[2] ?? '';
    const fracPart = m[3] ?? m[4] ?? '';
    const expPart = m[5] ? Number.parseInt(m[5], 10) : 0;
    if (!Number.isSafeInteger(expPart) || Math.abs(expPart) > 200) {
      throw new CasioError('Math ERROR', 'Exponent overflow');
    }

    const digits = `${intPart}${fracPart}`.replace(/^0+/, '') || '0';
    if (digits === '0') return BigRational.ZERO;

    const totalScale = expPart - fracPart.length;
    const baseNum = sign * BigInt(digits);
    if (totalScale >= 0) {
      return new BigRational(baseNum * 10n ** BigInt(totalScale), 1n);
    }
    return new BigRational(baseNum, 10n ** BigInt(-totalScale));
  }

  isZero(): boolean {
    return this.num === 0n;
  }

  isOne(): boolean {
    return this.num === 1n && this.den === 1n;
  }

  isMinusOne(): boolean {
    return this.num === -1n && this.den === 1n;
  }

  isInteger(): boolean {
    return this.den === 1n;
  }

  isPositive(): boolean {
    return this.num > 0n;
  }

  isNegative(): boolean {
    return this.num < 0n;
  }

  sign(): -1 | 0 | 1 {
    if (this.num > 0n) return 1;
    if (this.num < 0n) return -1;
    return 0;
  }

  neg(): BigRational {
    return new BigRational(-this.num, this.den);
  }

  abs(): BigRational {
    return this.num < 0n ? new BigRational(-this.num, this.den) : this;
  }

  inv(): BigRational {
    if (this.num === 0n) {
      throw new CasioError('Math ERROR', 'Division by zero');
    }
    return new BigRational(this.den, this.num);
  }

  add(other: BigRational): BigRational {
    if (this.num === 0n) return other;
    if (other.num === 0n) return this;
    return new BigRational(this.num * other.den + other.num * this.den, this.den * other.den);
  }

  sub(other: BigRational): BigRational {
    if (other.num === 0n) return this;
    if (this.num === 0n) return other.neg();
    return new BigRational(this.num * other.den - other.num * this.den, this.den * other.den);
  }

  mul(other: BigRational): BigRational {
    if (this.num === 0n || other.num === 0n) return BigRational.ZERO;
    return new BigRational(this.num * other.num, this.den * other.den);
  }

  div(other: BigRational): BigRational {
    if (other.num === 0n) {
      throw new CasioError('Math ERROR', 'Division by zero');
    }
    if (this.num === 0n) return BigRational.ZERO;
    return new BigRational(this.num * other.den, this.den * other.num);
  }

  powInt(exp: number): BigRational {
    if (!Number.isInteger(exp)) {
      throw new CasioError('Math ERROR', 'Non-integer exponent');
    }
    if (exp === 0) {
      if (this.num === 0n) {
        throw new CasioError('Math ERROR', '0^0 is undefined');
      }
      return BigRational.ONE;
    }
    if (exp < 0) {
      return this.inv().powInt(-exp);
    }
    if (exp > 256) {
      throw new CasioError('Math ERROR', 'Exponent too large for exact rational');
    }
    const e = BigInt(exp);
    return new BigRational(this.num ** e, this.den ** e);
  }

  equals(other: BigRational): boolean {
    return this.num === other.num && this.den === other.den;
  }

  compare(other: BigRational): -1 | 0 | 1 {
    const diff = this.num * other.den - other.num * this.den;
    if (diff < 0n) return -1;
    if (diff > 0n) return 1;
    return 0;
  }

  toDecimal(): Decimal {
    return new Decimal(this.num.toString()).div(new Decimal(this.den.toString()));
  }

  toMixed(): MixedParts | null {
    if (this.den === 1n) return null;
    const absN = absBigInt(this.num);
    if (absN <= this.den) return null;
    const sign: 1 | -1 = this.num < 0n ? -1 : 1;
    const whole = absN / this.den;
    const remNum = absN % this.den;
    if (remNum === 0n) return null;
    return { sign, whole, remNum, den: this.den };
  }

  toLatex(mixed = false): string {
    if (this.den === 1n) {
      return this.num.toString();
    }
    if (mixed) {
      const m = this.toMixed();
      if (m) {
        const prefix = m.sign < 0 ? '-' : '';
        return `${prefix}${m.whole.toString()}\\,\\frac{${m.remNum.toString()}}{${m.den.toString()}}`;
      }
    }
    if (this.num < 0n) {
      return `-\\frac{${(-this.num).toString()}}{${this.den.toString()}}`;
    }
    return `\\frac{${this.num.toString()}}{${this.den.toString()}}`;
  }

  toPlainString(mixed = false): string {
    if (this.den === 1n) return this.num.toString();
    if (mixed) {
      const m = this.toMixed();
      if (m) {
        const prefix = m.sign < 0 ? '-' : '';
        return `${prefix}${m.whole.toString()} ${m.remNum.toString()}/${m.den.toString()}`;
      }
    }
    return `${this.num.toString()}/${this.den.toString()}`;
  }
}
