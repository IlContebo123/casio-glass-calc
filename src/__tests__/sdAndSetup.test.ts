import { describe, expect, it } from 'vitest';
import { createDefaultMemory, createDefaultSetup, evaluateExpression } from '../math/evaluator';

describe('S<=>D, SHIFT =, Fraction Formats, and SETUP Number Formatting', () => {
  it('provides exact and decimal payloads for S<=>D toggling', () => {
    const res = evaluateExpression('\\frac{\\sqrt{2}}{2}').result;
    expect(res.defaultDisplay).toBe('exact');
    expect(res.exactLatex).toBe('\\frac{\\sqrt{2}}{2}');
    expect(res.decimalPlain).toBe('0.7071067812');

    const piRes = evaluateExpression('\\frac{\\pi}{6}').result;
    expect(piRes.exactLatex).toBe('\\frac{\\pi}{6}');
    expect(piRes.decimalPlain).toBe('0.5235987756');
  });

  it('supports SHIFT = immediate decimal output', () => {
    const res = evaluateExpression('\\frac{1}{3}', { forceDecimal: true }).result;
    expect(res.defaultDisplay).toBe('decimal');
    expect(res.decimalPlain).toBe('0.3333333333');
    expect(res.exactLatex).toBe('\\frac{1}{3}');
  });

  it('toggles improper (d/c) vs mixed (ab/c) fractions', () => {
    const setup = createDefaultSetup();
    setup.fractionFormat = 'ab/c';
    const mixed = evaluateExpression('\\frac{11}{6}', { setup }).result;
    expect(mixed.defaultDisplay).toBe('mixed');
    expect(mixed.mixedLatex).toBe('1\\,\\frac{5}{6}');
    expect(mixed.exactLatex).toBe('\\frac{11}{6}');

    setup.fractionFormat = 'd/c';
    const improper = evaluateExpression('\\frac{11}{6}', { setup }).result;
    expect(improper.defaultDisplay).toBe('exact');
    expect(improper.exactLatex).toBe('\\frac{11}{6}');
  });

  it('formats Fix, Sci, Norm 1, Norm 2, and ENG shift accurately', () => {
    const mem = createDefaultMemory();
    const fixSetup = createDefaultSetup();
    fixSetup.numberFormat = { type: 'Fix', digits: 2 };
    expect(evaluateExpression('\\pi', { setup: fixSetup, memory: mem }).result.decimalPlain).toBe('3.14');

    const sciSetup = createDefaultSetup();
    sciSetup.numberFormat = { type: 'Sci', digits: 3 };
    expect(evaluateExpression('1234.5', { setup: sciSetup, memory: mem }).result.decimalPlain).toBe('1.23×10^3');

    const norm1 = createDefaultSetup();
    norm1.numberFormat = { type: 'Norm', variant: 1 };
    expect(evaluateExpression('0.005', { setup: norm1, memory: mem }).result.decimalPlain).toBe('5×10^-3');

    const norm2 = createDefaultSetup();
    norm2.numberFormat = { type: 'Norm', variant: 2 };
    expect(evaluateExpression('0.005', { setup: norm2, memory: mem }).result.decimalPlain).toBe('0.005');

    const eng = evaluateExpression('12345', { setup: createDefaultSetup(), engShift: 0 }).result;
    expect(eng.decimalPlain).toBe('12345');
    const engShifted = evaluateExpression('12345', { setup: createDefaultSetup(), engShift: 1 }).result;
    expect(engShifted.decimalPlain).toBe('12345×10^0');
  });
});
