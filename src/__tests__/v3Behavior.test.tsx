import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import App from '../App';
import { useCalculator } from '../state/useCalculator';
import { createDefaultMemory, createDefaultSetup, evaluateExpression } from '../math/evaluator';
import { buildMathClipboardPayload, latexToPlainFallback } from '../clipboard/mathClipboard';

describe('v3 Casio behavior, Ans math token, evaluated caret, history stepping, and parentheses', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('inserts \\Ans as a clean math token (never \\text{Ans}), chains arithmetic, evaluates adjacent digits/coefficients, and AC resets cleanly', () => {
    const { result } = renderHook(() => useCalculator());

    // 1. Pressing ANS directly inserts \Ans without \text{...}
    act(() => {
      result.current.pressKey('ANS');
    });
    expect(result.current.exprLatex).toBe('\\Ans');
    expect(result.current.exprLatex).not.toContain('\\text{');

    // 2. Evaluate 123 + 456 = 579, then chain + 1 = 580 using \Ans
    act(() => {
      result.current.pressKey('AC');
      result.current.setExprLatex('123+456');
    });
    act(() => {
      result.current.pressKey('EQ');
    });
    expect(result.current.evalResult?.decimalPlain).toBe('579');

    act(() => {
      result.current.pressKey('ADD');
    });
    expect(result.current.exprLatex).toBe('\\Ans+');
    act(() => {
      result.current.pressKey('1');
    });
    expect(result.current.exprLatex).toBe('\\Ans+1');
    act(() => {
      result.current.pressKey('EQ');
    });
    expect(result.current.evalResult?.decimalPlain).toBe('580');

    // 3. Direct deterministic parser checks for \Ans implicit multiplication & clipboard formatting
    const setup = createDefaultSetup();
    const mem = createDefaultMemory();
    mem.Ans = { decimal: result.current.memory.Ans.decimal, exact: null };

    const doubled = evaluateExpression('2\\Ans', { setup, memory: mem });
    expect(doubled.result.decimalPlain).toBe('1160');

    const plainAdjacent = evaluateExpression('Ans2', { setup, memory: mem });
    expect(plainAdjacent.result.decimalPlain).toBe('1160');

    const latexAdjacent = evaluateExpression('\\Ans2', { setup, memory: mem });
    expect(latexAdjacent.result.decimalPlain).toBe('1160');

    expect(latexToPlainFallback('\\Ans+5')).toBe('Ans+5');
    const clip = buildMathClipboardPayload({
      mode: 'equation',
      expressionLatex: '\\Ans+5',
      resultLatex: '585',
      resultPlain: '585',
    });
    expect(clip.plain).toBe('Ans+5 = 585');
    expect(clip.html).toContain('<math xmlns="http://www.w3.org/1998/Math/MathML">');
    expect(clip.html).toContain('<mi>Ans</mi>');

    // 4. AC invokes editor reset bridge, clears state, and starts clean digits
    const resetSpy = vi.fn();
    const setValueSpy = vi.fn();
    result.current.editorRef.current = {
      reset: resetSpy,
      setValue: setValueSpy,
      focus: vi.fn(),
    } as unknown as NonNullable<typeof result.current.editorRef.current>;

    act(() => {
      result.current.pressKey('AC');
    });
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(result.current.exprLatex).toBe('');
    expect(result.current.evalResult).toBeNull();
    expect(result.current.justEvaluated).toBe(false);

    result.current.editorRef.current = null;
    act(() => {
      result.current.pressKey('7');
      result.current.pressKey('8');
    });
    expect(result.current.exprLatex).toBe('78');
  });

  it('hides caret immediately after = and restores it on LCD tap, LEFT/RIGHT Replay, or AC', () => {
    const { container } = render(<App />);
    const mathField = container.querySelector('.casio-math-field')!;
    const wrap = container.querySelector('.lcd-input-wrap')!;

    expect(mathField).not.toHaveClass('is-evaluated');
    expect(wrap).not.toHaveClass('is-evaluated');

    // Evaluate 2 + 3 =
    fireEvent.click(container.querySelector('[data-key="2"]')!);
    fireEvent.click(container.querySelector('[data-key="ADD"]')!);
    fireEvent.click(container.querySelector('[data-key="3"]')!);
    fireEvent.click(container.querySelector('[data-key="EQ"]')!);

    expect(screen.getByTestId('lcd-result')).toHaveTextContent('5');
    expect(mathField).toHaveClass('is-evaluated');
    expect(wrap).toHaveClass('is-evaluated');

    // Tapping LCD clears evaluated state and reveals caret again
    fireEvent.pointerDown(wrap);
    expect(mathField).not.toHaveClass('is-evaluated');
    expect(screen.queryByTestId('lcd-result')).not.toBeInTheDocument();

    // Evaluate again, then reveal caret via AC
    fireEvent.click(container.querySelector('[data-key="EQ"]')!);
    expect(mathField).toHaveClass('is-evaluated');
    fireEvent.click(container.querySelector('[data-key="AC"]')!);
    expect(mathField).not.toHaveClass('is-evaluated');
  });

  it('places caret at end on LEFT and start on RIGHT after evaluation', () => {
    const { result } = renderHook(() => useCalculator());
    const moveToStart = vi.fn();
    const moveToEnd = vi.fn();

    act(() => {
      result.current.setExprLatex('10+20');
    });
    act(() => {
      result.current.pressKey('EQ');
    });
    expect(result.current.justEvaluated).toBe(true);

    result.current.editorRef.current = {
      moveToStart,
      moveToEnd,
      focus: vi.fn(),
    } as unknown as NonNullable<typeof result.current.editorRef.current>;

    act(() => {
      result.current.pressKey('LEFT');
    });
    expect(moveToEnd).toHaveBeenCalledTimes(1);
    expect(moveToStart).not.toHaveBeenCalled();
    expect(result.current.justEvaluated).toBe(false);
    expect(result.current.evalResult).toBeNull();

    result.current.editorRef.current = null;
    act(() => {
      result.current.setExprLatex('30+40');
    });
    act(() => {
      result.current.pressKey('EQ');
    });
    result.current.editorRef.current = {
      moveToStart,
      moveToEnd,
      focus: vi.fn(),
    } as unknown as NonNullable<typeof result.current.editorRef.current>;

    act(() => {
      result.current.pressKey('RIGHT');
    });
    expect(moveToStart).toHaveBeenCalledTimes(1);
    expect(result.current.justEvaluated).toBe(false);
    expect(result.current.evalResult).toBeNull();
  });

  it('steps through calculation history one by one on UP and DOWN when empty or post-evaluated', () => {
    const { result } = renderHook(() => useCalculator());

    const runExpr = (expr: string) => {
      act(() => {
        result.current.setExprLatex(expr);
      });
      act(() => {
        result.current.pressKey('EQ');
      });
    };

    runExpr('1+1');
    runExpr('2+2');
    runExpr('3+3');

    expect(result.current.history).toHaveLength(3);
    expect(result.current.exprLatex).toBe('3+3');
    expect(result.current.evalResult?.decimalPlain).toBe('6');
    expect(result.current.justEvaluated).toBe(true);

    // Right after evaluating 3+3, UP steps to 2+2 (= 4) in post-evaluated state
    act(() => {
      result.current.pressKey('UP');
    });
    expect(result.current.exprLatex).toBe('2+2');
    expect(result.current.evalResult?.decimalPlain).toBe('4');
    expect(result.current.justEvaluated).toBe(true);

    // UP again steps to 1+1 (= 2)
    act(() => {
      result.current.pressKey('UP');
    });
    expect(result.current.exprLatex).toBe('1+1');
    expect(result.current.evalResult?.decimalPlain).toBe('2');
    expect(result.current.justEvaluated).toBe(true);

    // DOWN steps forward to 2+2 (= 4), then back to 3+3 (= 6)
    act(() => {
      result.current.pressKey('DOWN');
    });
    expect(result.current.exprLatex).toBe('2+2');
    expect(result.current.evalResult?.decimalPlain).toBe('4');

    act(() => {
      result.current.pressKey('DOWN');
    });
    expect(result.current.exprLatex).toBe('3+3');
    expect(result.current.evalResult?.decimalPlain).toBe('6');

    // Clear with AC -> empty display -> UP recalls newest (3+3 = 6), UP steps to 2+2 (= 4), DOWN back to 3+3 (= 6)
    act(() => {
      result.current.pressKey('AC');
    });
    expect(result.current.exprLatex).toBe('');
    expect(result.current.justEvaluated).toBe(false);

    act(() => {
      result.current.pressKey('UP');
    });
    expect(result.current.exprLatex).toBe('3+3');
    expect(result.current.evalResult?.decimalPlain).toBe('6');
    expect(result.current.justEvaluated).toBe(true);

    act(() => {
      result.current.pressKey('UP');
    });
    expect(result.current.exprLatex).toBe('2+2');
    expect(result.current.evalResult?.decimalPlain).toBe('4');

    act(() => {
      result.current.pressKey('DOWN');
    });
    expect(result.current.exprLatex).toBe('3+3');
    expect(result.current.evalResult?.decimalPlain).toBe('6');
  });

  it('starts a fresh expression when pressing ( or ) after evaluation, while keeping SHIFT+(%) chaining', () => {
    const { result } = renderHook(() => useCalculator());

    const evalFivePlusFive = () => {
      act(() => {
        result.current.setExprLatex('5+5');
      });
      act(() => {
        result.current.pressKey('EQ');
      });
      expect(result.current.evalResult?.decimalPlain).toBe('10');
      expect(result.current.justEvaluated).toBe(true);
    };

    // '(' starts fresh expression
    evalFivePlusFive();
    act(() => {
      result.current.pressKey('LPAREN');
    });
    expect(result.current.exprLatex).toBe('(');
    expect(result.current.evalResult).toBeNull();
    expect(result.current.justEvaluated).toBe(false);

    // ')' also clears old expression/result cleanly
    evalFivePlusFive();
    act(() => {
      result.current.pressKey('RPAREN');
    });
    expect(result.current.exprLatex).toBe(')');
    expect(result.current.evalResult).toBeNull();
    expect(result.current.justEvaluated).toBe(false);

    // SHIFT + '(' (%) still chains onto \Ans
    evalFivePlusFive();
    act(() => {
      result.current.pressKey('SHIFT');
    });
    act(() => {
      result.current.pressKey('LPAREN');
    });
    expect(result.current.exprLatex).toBe('\\Ans\\%');
    expect(result.current.evalResult).toBeNull();
    expect(result.current.justEvaluated).toBe(false);
  });
});
