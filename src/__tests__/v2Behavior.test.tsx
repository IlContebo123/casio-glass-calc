import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, createEvent, fireEvent, render, renderHook, screen } from '@testing-library/react';
import App from '../App';
import { useCalculator } from '../state/useCalculator';

describe('v2 Casio behavior, focus, DRG, power-off sleep, and glass UI', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    if (!document.querySelector('meta[name="theme-color"]')) {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      meta.setAttribute('content', '#1e293b');
      document.head.appendChild(meta);
    }
  });

  afterEach(() => {
    localStorage.clear();
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('handles authentic justEvaluated transitions for digits, operators, and Replay arrows', () => {
    const { result } = renderHook(() => useCalculator());

    // Helper to evaluate 2 + 3 = 5
    const evalTwoPlusThree = () => {
      act(() => {
        result.current.setExprLatex('2+3');
      });
      act(() => {
        result.current.pressKey('EQ');
      });
      expect(result.current.justEvaluated).toBe(true);
      expect(result.current.evalResult?.decimalPlain).toBe('5');
    };

    // 1. Pressing a digit after evaluation replaces old expression and clears result
    evalTwoPlusThree();
    act(() => {
      result.current.pressKey('5');
    });
    expect(result.current.exprLatex).toBe('5');
    expect(result.current.evalResult).toBeNull();
    expect(result.current.justEvaluated).toBe(false);

    // 2. Pressing binary/postfix operators clears stale result and chains Ans
    const chainCases: Array<{ label: string; steps: Array<() => void>; expectedSubstr: string }> = [
      { label: 'ADD', steps: [() => result.current.pressKey('ADD')], expectedSubstr: '+' },
      { label: 'MUL', steps: [() => result.current.pressKey('MUL')], expectedSubstr: '\\times' },
      { label: 'SQR', steps: [() => result.current.pressKey('SQR')], expectedSubstr: '^{2}' },
      { label: 'POW', steps: [() => result.current.pressKey('POW')], expectedSubstr: '^{\\placeholder{}}' },
      { label: 'INV', steps: [() => result.current.pressKey('INV')], expectedSubstr: '^{-1}' },
      {
        label: 'SHIFT+INV (x!)',
        steps: [
          () => result.current.pressKey('SHIFT'),
          () => result.current.pressKey('INV'),
        ],
        expectedSubstr: '!',
      },
    ];

    for (const testCase of chainCases) {
      evalTwoPlusThree();
      for (const step of testCase.steps) {
        act(() => {
          step();
        });
      }
      expect(result.current.evalResult, testCase.label).toBeNull();
      expect(result.current.justEvaluated, testCase.label).toBe(false);
      expect(result.current.exprLatex, testCase.label).toContain('\\Ans');
      expect(result.current.exprLatex, testCase.label).toContain(testCase.expectedSubstr);
    }

    // 3. Pressing LEFT or RIGHT (Replay) returns caret to end (LEFT) or start (RIGHT) of evaluated expr & clears stale result
    const moveToStart = vi.fn();
    const moveToEnd = vi.fn();
    const focus = vi.fn();

    evalTwoPlusThree();
    result.current.editorRef.current = {
      focus,
      moveToStart,
      moveToEnd,
    } as unknown as NonNullable<typeof result.current.editorRef.current>;

    act(() => {
      result.current.pressKey('LEFT');
    });
    expect(result.current.exprLatex).toBe('2+3');
    expect(result.current.evalResult).toBeNull();
    expect(result.current.justEvaluated).toBe(false);
    expect(moveToEnd).toHaveBeenCalledTimes(1);
    expect(moveToStart).not.toHaveBeenCalled();

    // Clear bridge before re-evaluating next step so state remains self-contained
    result.current.editorRef.current = null;
    evalTwoPlusThree();
    result.current.editorRef.current = {
      focus,
      moveToStart,
      moveToEnd,
    } as unknown as NonNullable<typeof result.current.editorRef.current>;

    act(() => {
      result.current.pressKey('RIGHT');
    });
    expect(result.current.exprLatex).toBe('2+3');
    expect(result.current.evalResult).toBeNull();
    expect(result.current.justEvaluated).toBe(false);
    expect(moveToStart).toHaveBeenCalledTimes(1);
  });

  it('supports justEvaluated chaining and Replay in the full App UI', () => {
    const { container } = render(<App />);

    // 1 + 2 = 3
    fireEvent.click(container.querySelector('[data-key="1"]')!);
    fireEvent.click(container.querySelector('[data-key="ADD"]')!);
    fireEvent.click(container.querySelector('[data-key="2"]')!);
    fireEvent.click(container.querySelector('[data-key="EQ"]')!);
    expect(screen.getByTestId('lcd-result')).toHaveTextContent('3');

    // + 4 = 7 (Ans chaining)
    fireEvent.click(container.querySelector('[data-key="ADD"]')!);
    expect(screen.queryByTestId('lcd-result')).not.toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-key="4"]')!);
    fireEvent.click(container.querySelector('[data-key="EQ"]')!);
    expect(screen.getByTestId('lcd-result')).toHaveTextContent('7');

    // Digit after '=' replaces old expression and clears result
    fireEvent.click(container.querySelector('[data-key="9"]')!);
    expect(screen.queryByTestId('lcd-result')).not.toBeInTheDocument();
    fireEvent.click(container.querySelector('[data-key="EQ"]')!);
    expect(screen.getByTestId('lcd-result')).toHaveTextContent('9');

    // Replay LEFT clears stale result while keeping expression
    fireEvent.click(container.querySelector('[data-key="LEFT"]')!);
    expect(screen.queryByTestId('lcd-result')).not.toBeInTheDocument();
  });

  it('opens DRG menu via SHIFT + Ans and inserts °, r, g unit tokens', () => {
    const { result } = renderHook(() => useCalculator());

    act(() => {
      result.current.setExprLatex('30');
    });
    act(() => {
      result.current.pressKey('SHIFT');
    });
    act(() => {
      result.current.pressKey('ANS');
    });
    expect(result.current.overlay?.kind).toBe('DRG');

    act(() => {
      result.current.handleOverlayDigit(1);
    });
    expect(result.current.exprLatex).toBe('30^{\\circ}');

    act(() => {
      result.current.pressKey('SHIFT');
    });
    act(() => {
      result.current.pressKey('ANS');
    });
    act(() => {
      result.current.handleOverlayDigit(2);
    });
    expect(result.current.exprLatex).toBe('30^{\\circ}^{\\mathrm{r}}');

    act(() => {
      result.current.setExprLatex('100');
    });
    act(() => {
      result.current.pressKey('SHIFT');
    });
    act(() => {
      result.current.pressKey('ANS');
    });
    act(() => {
      result.current.handleOverlayDigit(3);
    });
    expect(result.current.exprLatex).toBe('100^{\\mathrm{g}}');

    // UI integration check for DRG menu & Ans legend
    const { container } = render(<App />);
    const ansBtn = container.querySelector('[data-key="ANS"]')!;
    expect(ansBtn).toHaveTextContent('Ans');
    expect(ansBtn).toHaveAttribute('aria-label', expect.stringContaining('DRG▸'));
    expect(ansBtn.parentElement).toHaveTextContent('DRG▸');

    fireEvent.click(container.querySelector('[data-key="SHIFT"]')!);
    fireEvent.click(ansBtn);

    const drgMenu = screen.getByRole('menu', { name: 'DRG Angle Unit Menu' });
    expect(drgMenu).toBeInTheDocument();
    expect(drgMenu).toHaveTextContent('1: °');
    expect(drgMenu).toHaveTextContent('2: r');
    expect(drgMenu).toHaveTextContent('3: g');

    fireEvent.click(screen.getByRole('button', { name: /1: °/ }));
    expect(screen.queryByRole('menu', { name: 'DRG Angle Unit Menu' })).not.toBeInTheDocument();
  });

  it('handles SHIFT + AC (OFF) sleep screen, ignores keys while off, and wakes on ON with memory intact', () => {
    const closeSpy = vi.spyOn(window, 'close').mockImplementation(() => {});
    const { container } = render(<App />);

    // Store 42 into M via M+ so memory indicator 'M' turns active
    fireEvent.click(container.querySelector('[data-key="4"]')!);
    fireEvent.click(container.querySelector('[data-key="2"]')!);
    fireEvent.click(container.querySelector('[data-key="MPLUS"]')!);
    expect(screen.getByTestId('lcd-result')).toHaveTextContent('42');

    // Power off with SHIFT + AC
    fireEvent.click(container.querySelector('[data-key="SHIFT"]')!);
    fireEvent.click(container.querySelector('[data-key="AC"]')!);

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText('fx-570ES PLUS · Powered Off')).toBeInTheDocument();
    expect(screen.getByText('Tap [ON] to wake')).toBeInTheDocument();

    // Non-ON keys stay ignored while powered off
    fireEvent.click(container.querySelector('[data-key="5"]')!);
    fireEvent.click(container.querySelector('[data-key="MODE"]')!);
    expect(screen.getByText('fx-570ES PLUS · Powered Off')).toBeInTheDocument();

    // Waking via ON restores LCD and preserves memory M=42
    fireEvent.click(container.querySelector('[data-key="ON"]')!);
    expect(screen.queryByText('fx-570ES PLUS · Powered Off')).not.toBeInTheDocument();

    fireEvent.click(container.querySelector('[data-key="RCL"]')!);
    fireEvent.click(container.querySelector('[data-key="MPLUS"]')!);
    expect(screen.getByTestId('lcd-result')).toHaveTextContent('42');
  });

  it('prevents focus stealing on keypad and D-pad mouseDown events', () => {
    const { container } = render(<App />);

    const digitBtn = container.querySelector('[data-key="1"]')!;
    const leftDpadBtn = container.querySelector('[data-key="LEFT"]')!;

    const digitMouseDown = createEvent.mouseDown(digitBtn);
    fireEvent(digitBtn, digitMouseDown);
    expect(digitMouseDown.defaultPrevented).toBe(true);

    const dpadMouseDown = createEvent.mouseDown(leftDpadBtn);
    fireEvent(leftDpadBtn, dpadMouseDown);
    expect(dpadMouseDown.defaultPrevented).toBe(true);
  });

  it('cycles 3-state Auto -> Light -> Dark themeMode, updates theme-color meta, and switches skins', () => {
    // Mock system dark preference so Auto resolves to Dark initially
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('dark'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const { container } = render(<App />);
    const meta = document.querySelector('meta[name="theme-color"]')!;
    const themeBtn = screen.getByRole('button', { name: /Theme mode:/i });

    // Auto (with dark system preference) -> dark theme
    expect(themeBtn).toHaveTextContent('Auto');
    expect(container.querySelector('.theme-dark')).toBeInTheDocument();
    const autoDarkColor = meta.getAttribute('content');
    expect(autoDarkColor).toBeTruthy();

    // Auto -> Light
    fireEvent.click(themeBtn);
    expect(themeBtn).toHaveTextContent('Light');
    expect(container.querySelector('.theme-light')).toBeInTheDocument();
    expect(document.documentElement.style.colorScheme).toBe('light');
    const lightColor = meta.getAttribute('content');
    expect(lightColor).toBeTruthy();
    expect(lightColor).not.toBe(autoDarkColor);

    // Light -> Dark
    fireEvent.click(themeBtn);
    expect(themeBtn).toHaveTextContent('Dark');
    expect(container.querySelector('.theme-dark')).toBeInTheDocument();
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(meta.getAttribute('content')).toBe(autoDarkColor);

    // Skin switching across Liquid -> Solid -> Classic -> Liquid (Aqua renamed to Solid, Obsidian removed)
    const skinBtn = screen.getByRole('button', { name: /Skin:/i });
    expect(skinBtn).toHaveTextContent('Liquid');
    expect(container.querySelector('.app-viewport[data-skin="liquid"]')).toBeInTheDocument();

    fireEvent.click(skinBtn);
    expect(skinBtn).toHaveTextContent('Solid');
    expect(container.querySelector('.app-viewport[data-skin="solid"]')).toBeInTheDocument();

    fireEvent.click(skinBtn);
    expect(skinBtn).toHaveTextContent('Classic');
    expect(container.querySelector('.app-viewport[data-skin="classic"]')).toBeInTheDocument();

    fireEvent.click(skinBtn);
    expect(skinBtn).toHaveTextContent('Liquid');
    expect(container.querySelector('.app-viewport[data-skin="liquid"]')).toBeInTheDocument();
    expect(container.querySelector('.app-viewport[data-skin="aqua"]')).not.toBeInTheDocument();
    expect(container.querySelector('.app-viewport[data-skin="obsidian"]')).not.toBeInTheDocument();
  });
});
