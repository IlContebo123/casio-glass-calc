import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import Decimal from 'decimal.js';
import { CasioError } from '../math/errors';
import { createDefaultMemory, createDefaultSetup, evaluateExpression } from '../math/evaluator';
import { solveEquation } from '../math/solver';
import { useCalculator } from '../state/useCalculator';

describe('Memory (Ans, STO/RCL, M+/M-, CLR), CALC, and SOLVE', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('chains Ans preserving exact values', () => {
    const setup = createDefaultSetup();
    let mem = createDefaultMemory();
    const first = evaluateExpression('1\\div 3', { setup, memory: mem });
    mem = { ...mem, Ans: { decimal: first.result.decimalValue, exact: first.result.exactValue } };

    const chained = evaluateExpression('\\text{Ans}\\times 3', { setup, memory: mem });
    expect(chained.result.exactLatex).toBe('1');
    expect(chained.result.decimalPlain).toBe('1');
  });

  it('persists STO/RCL variables, M+/M-, and supports SHIFT 9 CLR', () => {
    const { result, unmount } = renderHook(() => useCalculator());

    act(() => {
      result.current.setExprLatex('2\\div 3');
    });
    act(() => {
      result.current.pressKey('EQ');
    });
    // SHIFT -> RCL (STO) -> (-) (A)
    act(() => {
      result.current.pressKey('SHIFT');
    });
    act(() => {
      result.current.pressKey('RCL');
    });
    act(() => {
      result.current.pressKey('NEG');
    });
    expect(result.current.memory.A.decimal.toNumber()).toBeCloseTo(2 / 3, 10);

    // M+ and SHIFT M-
    act(() => {
      result.current.setExprLatex('10');
    });
    act(() => {
      result.current.pressKey('MPLUS');
    });
    expect(result.current.memory.M.decimal.toNumber()).toBe(10);

    act(() => {
      result.current.setExprLatex('3');
    });
    act(() => {
      result.current.pressKey('SHIFT');
    });
    act(() => {
      result.current.pressKey('MPLUS');
    });
    expect(result.current.memory.M.decimal.toNumber()).toBe(7);

    // Unmount and remount to verify localStorage persistence
    unmount();
    const remounted = renderHook(() => useCalculator());
    expect(remounted.result.current.memory.A.decimal.toNumber()).toBeCloseTo(2 / 3, 10);
    expect(remounted.result.current.memory.M.decimal.toNumber()).toBe(7);

    // SHIFT 9 -> 2 (Memory) -> = (Yes)
    act(() => {
      remounted.result.current.pressKey('SHIFT');
    });
    act(() => {
      remounted.result.current.pressKey('9');
    });
    act(() => {
      remounted.result.current.pressKey('2');
    });
    act(() => {
      remounted.result.current.pressKey('EQ');
    });
    expect(remounted.result.current.memory.A.decimal.toNumber()).toBe(0);
    expect(remounted.result.current.memory.M.decimal.toNumber()).toBe(0);
  });

  it('walks through sequential CALC variable prompts and evaluates', () => {
    const { result } = renderHook(() => useCalculator());
    act(() => {
      result.current.setExprLatex('A\\times X + B');
    });
    act(() => {
      result.current.pressKey('CALC');
    });
    expect(result.current.promptFlow?.vars).toEqual(['A', 'X', 'B']);

    // Enter A = 2
    act(() => {
      result.current.pressKey('2');
    });
    act(() => {
      result.current.pressKey('EQ');
    });
    // Enter X = 5
    act(() => {
      result.current.pressKey('5');
    });
    act(() => {
      result.current.pressKey('EQ');
    });
    // Enter B = 3
    act(() => {
      result.current.pressKey('3');
    });
    act(() => {
      result.current.pressKey('EQ');
    });

    expect(result.current.promptFlow?.result?.kind).toBe('CALC');
    expect(result.current.evalResult?.decimalPlain).toBe('13');
  });

  it('solves equations numerically via SOLVE with L-R residual and authentic errors', () => {
    const setup = createDefaultSetup();
    const mem = createDefaultMemory();

    const s1 = solveEquation('X^{2}-2=0', new Decimal(1), setup, mem);
    expect(s1.root.toNumber()).toBeCloseTo(Math.SQRT2, 12);
    expect(s1.residual.abs().toNumber()).toBeLessThan(1e-12);

    const s2 = solveEquation('A X + B = 10', new Decimal(0), setup, mem, {
      A: { decimal: new Decimal(2), exact: null },
      B: { decimal: new Decimal(4), exact: null },
    });
    expect(s2.root.toNumber()).toBeCloseTo(3, 12);

    const radSetup = createDefaultSetup();
    radSetup.angleUnit = 'Rad';
    const dottie = solveEquation('\\cos(X)=X', new Decimal('0.5'), radSetup, mem);
    expect(dottie.root.toNumber()).toBeCloseTo(0.73908513321516, 10);

    try {
      solveEquation('A+B=5', new Decimal(0), setup, mem);
      expect.fail('Expected Variable ERROR');
    } catch (e) {
      expect((e as CasioError).kind).toBe('Variable ERROR');
    }

    try {
      solveEquation('X^{2}+1=0', new Decimal(0), setup, mem);
      expect.fail("Expected Can't Solve");
    } catch (e) {
      expect((e as CasioError).kind).toBe("Can't Solve");
    }
  });
});
