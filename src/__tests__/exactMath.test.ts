import { describe, expect, it } from 'vitest';
import { CasioError } from '../math/errors';
import { createDefaultMemory, createDefaultSetup, evaluateExpression } from '../math/evaluator';
import type { AngleUnit } from '../math/types';

function evalWithAngle(latex: string, angleUnit: AngleUnit = 'Deg') {
  const setup = createDefaultSetup();
  setup.angleUnit = angleUnit;
  return evaluateExpression(latex, { setup, memory: createDefaultMemory() }).result;
}

describe('Exact Fraction, Radical, Trig & Casio Precedence Math', () => {
  it('evaluates exact fractions without IEEE-754 drift', () => {
    const res1 = evalWithAngle('\\frac{1}{3}+\\frac{1}{6}');
    expect(res1.exactLatex).toBe('\\frac{1}{2}');
    expect(res1.decimalPlain).toBe('0.5');

    const res2 = evalWithAngle('0.1+0.2');
    expect(res2.exactLatex).toBe('\\frac{3}{10}');
    expect(res2.decimalPlain).toBe('0.3');

    const mixed = evalWithAngle('1\\,\\frac{1}{2}+\\frac{1}{3}');
    expect(mixed.exactLatex).toBe('\\frac{11}{6}');
    expect(mixed.mixedLatex).toBe('1\\,\\frac{5}{6}');

    // Unbraced single-digit MathLive LaTeX serializations
    expect(evalWithAngle('\\frac13+\\frac16').exactLatex).toBe('\\frac{1}{2}');
    expect(evalWithAngle('\\frac1{12}+\\frac5{12}').exactLatex).toBe('\\frac{1}{2}');
    expect(evalWithAngle('1\\,\\frac12+\\frac12').exactLatex).toBe('2');
  });

  it('simplifies radicals, rationalizes denominators, and handles nth roots', () => {
    expect(evalWithAngle('\\sqrt{12}+\\sqrt{27}').exactLatex).toBe('5\\sqrt{3}');
    expect(evalWithAngle('\\sqrt2\\times\\sqrt8').exactLatex).toBe('4');
    expect(evalWithAngle('\\frac{1}{\\sqrt{2}}').exactLatex).toBe('\\frac{\\sqrt{2}}{2}');
    expect(evalWithAngle('\\frac{1}{1+\\sqrt{2}}').exactLatex).toBe('-1+\\sqrt{2}');
    expect(evalWithAngle('\\sqrt{3+2\\sqrt{2}}').exactLatex).toBe('1+\\sqrt{2}');
    expect(evalWithAngle('\\sqrt[3]{54}').exactLatex).toBe('3\\sqrt[3]{2}');
    expect(evalWithAngle('\\sqrt[3]{-8}').exactLatex).toBe('-2');
  });

  it('evaluates exact special-angle trig and inverse trig across Deg, Rad, Gra', () => {
    expect(evalWithAngle('\\sin(30)', 'Deg').exactLatex).toBe('\\frac{1}{2}');
    expect(evalWithAngle('\\cos(45)', 'Deg').exactLatex).toBe('\\frac{\\sqrt{2}}{2}');
    expect(evalWithAngle('\\tan(60)', 'Deg').exactLatex).toBe('\\sqrt{3}');
    expect(evalWithAngle('\\sin(15)', 'Deg').exactLatex).toBe('\\frac{-\\sqrt{2}+\\sqrt{6}}{4}');

    expect(evalWithAngle('\\sin(\\frac{\\pi}{6})', 'Rad').exactLatex).toBe('\\frac{1}{2}');
    expect(evalWithAngle('\\sin(50)', 'Gra').exactLatex).toBe('\\frac{\\sqrt{2}}{2}');

    expect(evalWithAngle('\\sin^{-1}(\\frac{1}{2})', 'Deg').exactLatex).toBe('30');
    expect(evalWithAngle('\\sin^{-1}(\\frac{1}{2})', 'Rad').exactLatex).toBe('\\frac{\\pi}{6}');
    expect(evalWithAngle('\\arctan(\\sqrt{3})', 'Rad').exactLatex).toBe('\\frac{\\pi}{3}');

    expect(() => evalWithAngle('\\tan(90)', 'Deg')).toThrowError(CasioError);
  });

  it('evaluates DRG angle unit overrides (°, r, g) regardless of global angle unit', () => {
    expect(evalWithAngle('\\sin(30^{\\circ})', 'Rad').exactLatex).toBe('\\frac{1}{2}');
    expect(evalWithAngle('\\sin(30^\\circ)', 'Rad').exactLatex).toBe('\\frac{1}{2}');
    expect(evalWithAngle('\\sin((\\frac{\\pi}{6})^{\\mathrm{r}})', 'Deg').exactLatex).toBe('\\frac{1}{2}');
    expect(evalWithAngle('\\cos(100^{\\mathrm{g}})', 'Deg').exactLatex).toBe('0');
    expect(evalWithAngle('\\sin(50^{\\mathrm{g}})', 'Deg').exactLatex).toBe('\\frac{\\sqrt{2}}{2}');
  });

  it('enforces authentic Casio fx-570ES PLUS precedence rules', () => {
    // Implicit multiplication binds tighter than explicit ÷ / ×
    expect(evalWithAngle('6\\div 2(1+2)').exactLatex).toBe('1');
    const inv2Pi = evalWithAngle('1\\div 2\\pi');
    expect(inv2Pi.decimalValue.toNumber()).toBeCloseTo(1 / (2 * Math.PI), 12);

    // Powers bind tighter than unary minus
    expect(evalWithAngle('-2^{2}').exactLatex).toBe('-4');
    expect(evalWithAngle('(-2)^{2}').exactLatex).toBe('4');
    // Right-associative tower
    expect(evalWithAngle('2^{3^{2}}').exactLatex).toBe('512');
  });

  it('evaluates combinatorics, factorials, percent, DMS, calculus, and Pol/Rec', () => {
    expect(evalWithAngle('5\\mathbf{C}2').exactLatex).toBe('10');
    expect(evalWithAngle('5\\mathbf{P}2').exactLatex).toBe('20');
    expect(evalWithAngle('6!').exactLatex).toBe('720');
    expect(evalWithAngle('50\\%').exactLatex).toBe('\\frac{1}{2}');
    expect(evalWithAngle("30^{\\circ}30'0''", 'Deg').exactLatex).toBe('\\frac{61}{2}');

    const integ = evalWithAngle('\\int_{0}^{1}(X^{2})\\,dX + 5');
    expect(integ.decimalValue.toNumber()).toBeCloseTo(5 + 1 / 3, 10);

    const deriv = evalWithAngle('\\frac{d}{dX}(X^{3})|_{X=2}');
    expect(deriv.decimalValue.toNumber()).toBeCloseTo(12, 8);

    expect(evalWithAngle('\\sum_{X=1}^{4}(X^{2})').exactLatex).toBe('30');

    const pol = evalWithAngle('\\text{Pol}(3, 4)');
    expect(pol.multiOutputs?.[0].plain).toBe('5');
  });

  it('throws authentic Casio error kinds', () => {
    try {
      evalWithAngle('1\\div 0');
      expect.fail('Expected Math ERROR');
    } catch (e) {
      expect(e).toBeInstanceOf(CasioError);
      expect((e as CasioError).kind).toBe('Math ERROR');
    }

    try {
      evalWithAngle('\\frac{\\placeholder{}}{2}');
      expect.fail('Expected Syntax ERROR');
    } catch (e) {
      expect(e).toBeInstanceOf(CasioError);
      expect((e as CasioError).kind).toBe('Syntax ERROR');
    }

    try {
      evalWithAngle('\\text{RanInt\\#}(5, 2)');
      expect.fail('Expected Argument ERROR');
    } catch (e) {
      expect(e).toBeInstanceOf(CasioError);
      expect((e as CasioError).kind).toBe('Argument ERROR');
    }
  });
});
