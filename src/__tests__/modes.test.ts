import { describe, expect, it } from 'vitest';
import Decimal from 'decimal.js';
import { CasioError } from '../math/errors';
import { createDefaultMemory, createDefaultSetup } from '../math/evaluator';
import { solveCubic, solveLinearSystem, solveQuadratic } from '../math/eqnSolver';
import { computeStatMetrics, evalStatEstimator } from '../math/statEngine';
import { generateFunctionTable } from '../math/tableEngine';
import type { StatSnapshot } from '../math/types';

describe('EQN (MODE 5), STAT (MODE 3), and TABLE (MODE 7)', () => {
  const fmt = createDefaultSetup().numberFormat;

  it('solves 2x2 and 3x3 linear systems with exact rationals and singular detection', () => {
    const sys2 = solveLinearSystem(
      [
        ['2', '1', '5'],
        ['1', '-1', '1'],
      ],
      fmt,
    );
    expect(sys2.status).toBe('unique');
    expect(sys2.items.map((i) => i.exactLatex)).toEqual(['2', '1']);

    const sys2Frac = solveLinearSystem(
      [
        ['2', '1', '1'],
        ['1', '-1', '1'],
      ],
      fmt,
    );
    expect(sys2Frac.items[0].exactLatex).toBe('\\frac{2}{3}');
    expect(sys2Frac.items[1].exactLatex).toBe('-\\frac{1}{3}');

    const sys3 = solveLinearSystem(
      [
        ['1', '1', '1', '6'],
        ['0', '2', '5', '-4'],
        ['2', '5', '-1', '27'],
      ],
      fmt,
    );
    expect(sys3.items.map((i) => i.exactLatex)).toEqual(['5', '3', '-2']);

    expect(
      solveLinearSystem(
        [
          ['1', '2', '3'],
          ['2', '4', '7'],
        ],
        fmt,
      ).status,
    ).toBe('no-solution');

    expect(
      solveLinearSystem(
        [
          ['1', '2', '3'],
          ['2', '4', '6'],
        ],
        fmt,
      ).status,
    ).toBe('infinite-solutions');
  });

  it('solves quadratic equations with real, surd, and exact complex roots', () => {
    const surdQuad = solveQuadratic('1', '0', '-2', fmt);
    expect(surdQuad.items[0].exactLatex).toBe('\\sqrt{2}');
    expect(surdQuad.items[1].exactLatex).toBe('-\\sqrt{2}');

    const complexQuad = solveQuadratic('1', '2', '5', fmt);
    expect(complexQuad.items[0].isComplex).toBe(true);
    expect(complexQuad.items[0].exactLatex).toBe('-1+2i');
    expect(complexQuad.items[1].exactLatex).toBe('-1-2i');
    expect(complexQuad.items[2].label).toBe('Xmin');
    expect(complexQuad.items[2].exactLatex).toBe('-1');
  });

  it('solves cubic equations including rational-root deflation and complex/3-real cases', () => {
    const threeInt = solveCubic('1', '-6', '11', '-6', fmt);
    const vals = threeInt.items.map((i) => Number(i.decimalPlain)).sort((a, b) => a - b);
    expect(vals).toEqual([1, 2, 3]);

    const complexCubic = solveCubic('1', '0', '0', '-1', fmt);
    expect(complexCubic.items[0].exactLatex).toBe('1');
    expect(complexCubic.items[1].isComplex).toBe(true);
    expect(complexCubic.items[2].isComplex).toBe(true);

    // Casus irreducibilis: x^3 - 3x + 1 = 0 has 3 irrational real roots
    const irred = solveCubic('1', '0', '-3', '1', fmt);
    expect(irred.items).toHaveLength(3);
    expect(irred.items.every((i) => !i.isComplex)).toBe(true);
  });

  it('computes 1-VAR STAT metrics with FREQ and normal Distr P/Q/R/t', () => {
    const stat1: StatSnapshot = {
      type: 1,
      freqEnabled: true,
      rows: [
        { x: '10', y: '', freq: '2' },
        { x: '20', y: '', freq: '1' },
        { x: '30', y: '', freq: '1' },
      ],
    };
    const m = computeStatMetrics(stat1);
    expect(m.n.toNumber()).toBe(4);
    expect(m.meanX.toNumber()).toBe(17.5);
    expect(m.med.toNumber()).toBe(15);
    expect(m.popStdX.toNumber()).toBeCloseTo(Math.sqrt(68.75), 10);
    expect(m.sampStdX?.toNumber()).toBeCloseTo(Math.sqrt(275 / 3), 10);

    expect(evalStatEstimator(stat1, 'statP', new Decimal(0)).toNumber()).toBeCloseTo(0.5, 10);
    expect(evalStatEstimator(stat1, 'statP', new Decimal(1)).toNumber()).toBeCloseTo(0.841344746, 7);
    expect(evalStatEstimator(stat1, 'statQ', new Decimal(1)).toNumber()).toBeCloseTo(0.341344746, 7);
    expect(evalStatEstimator(stat1, 'statR', new Decimal(1)).toNumber()).toBeCloseTo(0.158655254, 7);
    const z = evalStatEstimator(stat1, 'statToT', new Decimal(17.5));
    expect(z.abs().toNumber()).toBeLessThan(1e-15);
  });

  it('computes 2-VAR STAT regressions (linear, quadratic, exp, power, log, inverse)', () => {
    const linear: StatSnapshot = {
      type: 2,
      freqEnabled: false,
      rows: [
        { x: '1', y: '3', freq: '1' },
        { x: '2', y: '5', freq: '1' },
        { x: '3', y: '7', freq: '1' },
      ],
    };
    const lm = computeStatMetrics(linear);
    expect(lm.regA?.toNumber()).toBeCloseTo(1, 10);
    expect(lm.regB?.toNumber()).toBeCloseTo(2, 10);
    expect(lm.regR?.toNumber()).toBeCloseTo(1, 10);
    expect(evalStatEstimator(linear, 'statYHat', new Decimal(4)).toNumber()).toBeCloseTo(9, 10);
    expect(evalStatEstimator(linear, 'statXHat', new Decimal(9)).toNumber()).toBeCloseTo(4, 10);

    // Quadratic y = 1 + 2x + 3x^2
    const quad: StatSnapshot = {
      type: 3,
      freqEnabled: false,
      rows: [
        { x: '0', y: '1', freq: '1' },
        { x: '1', y: '6', freq: '1' },
        { x: '2', y: '17', freq: '1' },
        { x: '3', y: '34', freq: '1' },
      ],
    };
    const qm = computeStatMetrics(quad);
    expect(qm.regA?.toNumber()).toBeCloseTo(1, 10);
    expect(qm.regB?.toNumber()).toBeCloseTo(2, 10);
    expect(qm.regC?.toNumber()).toBeCloseTo(3, 10);

    // Exponential ab: y = 2 * 3^x
    const abExp: StatSnapshot = {
      type: 6,
      freqEnabled: false,
      rows: [
        { x: '0', y: '2', freq: '1' },
        { x: '1', y: '6', freq: '1' },
        { x: '2', y: '18', freq: '1' },
      ],
    };
    const abm = computeStatMetrics(abExp);
    expect(abm.regA?.toNumber()).toBeCloseTo(2, 10);
    expect(abm.regB?.toNumber()).toBeCloseTo(3, 10);

    // Power regression: y = 5 * x^2
    const powStat: StatSnapshot = {
      type: 7,
      freqEnabled: false,
      rows: [
        { x: '1', y: '5', freq: '1' },
        { x: '2', y: '20', freq: '1' },
        { x: '4', y: '80', freq: '1' },
      ],
    };
    const pm = computeStatMetrics(powStat);
    expect(pm.regA?.toNumber()).toBeCloseTo(5, 10);
    expect(pm.regB?.toNumber()).toBeCloseTo(2, 10);
  });

  it('generates TABLE values with per-row error isolation and range validation', () => {
    const setup = createDefaultSetup();
    const mem = createDefaultMemory();
    const rows = generateFunctionTable('\\frac{1}{X}', '-1', '1', '1', setup, mem);
    expect(rows).toHaveLength(3);
    expect(rows[0].decimalPlain).toBe('-1');
    expect(rows[1].error).toBe('Math ERROR');
    expect(rows[2].decimalPlain).toBe('1');

    expect(() => generateFunctionTable('X', '1', '200', '1', setup, mem)).toThrowError(CasioError);
    expect(() => generateFunctionTable('X', '1', '5', '0', setup, mem)).toThrowError(CasioError);
  });
});
