import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import App from '../App';
import { mapKeyboardEventToCasioKey } from '../data/keypadLayout';
import { useCalculator } from '../state/useCalculator';

describe('v4 Polish: Solid skin, big keycaps, RCL/STO toggle & memory overlay, wrap-around, haptics, IME, key animation', () => {
  const originalMatchMedia = window.matchMedia;
  const originalVibrate = navigator.vibrate;

  beforeEach(() => {
    localStorage.clear();
    if (!document.querySelector('meta[name="theme-color"]')) {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      meta.setAttribute('content', '#e4e7ec');
      document.head.appendChild(meta);
    }
  });

  afterEach(() => {
    localStorage.clear();
    window.matchMedia = originalMatchMedia;
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: originalVibrate,
    });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('defaults fresh sessions to Liquid + Auto, migrates legacy aqua -> solid, and sets exact theme-color across all 4 combos', () => {
    const mockPrefersDark = (dark: boolean) => {
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: dark && query.includes('prefers-color-scheme: dark'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));
    };

    mockPrefersDark(false);
    const { container, unmount } = render(<App />);
    const meta = document.querySelector('meta[name="theme-color"]')!;

    // Fresh session: Liquid + Auto (Light)
    expect(screen.getByRole('button', { name: /Skin:/i })).toHaveTextContent('Liquid');
    expect(screen.getByRole('button', { name: /Theme mode:/i })).toHaveTextContent('Auto');
    expect(container.querySelector('.app-viewport[data-skin="liquid"][data-theme="light"]')).toBeInTheDocument();
    expect(meta.getAttribute('content')).toBe('#e4e7ec');

    // Auto -> Light -> Dark (Liquid Dark)
    const themeBtn = screen.getByRole('button', { name: /Theme mode:/i });
    fireEvent.click(themeBtn);
    expect(meta.getAttribute('content')).toBe('#e4e7ec');
    fireEvent.click(themeBtn);
    expect(container.querySelector('.app-viewport[data-skin="liquid"][data-theme="dark"]')).toBeInTheDocument();
    expect(meta.getAttribute('content')).toBe('#232a30');

    // Liquid -> Solid (Solid Dark)
    const skinBtn = screen.getByRole('button', { name: /Skin:/i });
    fireEvent.click(skinBtn);
    expect(skinBtn).toHaveTextContent('Solid');
    expect(container.querySelector('.app-viewport[data-skin="solid"][data-theme="dark"]')).toBeInTheDocument();
    expect(meta.getAttribute('content')).toBe('#14181e');

    // Solid Dark -> Auto (Light)
    fireEvent.click(themeBtn);
    expect(container.querySelector('.app-viewport[data-skin="solid"][data-theme="light"]')).toBeInTheDocument();
    expect(meta.getAttribute('content')).toBe('#eaeef3');

    unmount();

    // Legacy localStorage `aqua` migrates cleanly to `solid`
    localStorage.setItem(
      'casio_glass_prefs_v1',
      JSON.stringify({ themeMode: 'light', skin: 'aqua', showHints: false, copyMode: 'equation', compact: false }),
    );
    const remounted = render(<App />);
    expect(screen.getByRole('button', { name: /Skin:/i })).toHaveTextContent('Solid');
    expect(remounted.container.querySelector('.app-viewport[data-skin="solid"]')).toBeInTheDocument();
  });

  it('cycles Liquid -> Solid -> Classic -> Liquid, sets Classic theme-color in Light/Dark, and persists Classic across remounts', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const { container, unmount } = render(<App />);
    const meta = document.querySelector('meta[name="theme-color"]')!;
    const skinBtn = screen.getByRole('button', { name: /Skin:/i });
    const themeBtn = screen.getByRole('button', { name: /Theme mode:/i });

    // Liquid -> Solid -> Classic
    expect(skinBtn).toHaveTextContent('Liquid');
    fireEvent.click(skinBtn);
    expect(skinBtn).toHaveTextContent('Solid');
    fireEvent.click(skinBtn);
    expect(skinBtn).toHaveTextContent('Classic');

    expect(document.documentElement.dataset.skin).toBe('classic');
    expect(container.querySelector('.app-viewport.skin-classic[data-skin="classic"][data-theme="light"]')).toBeInTheDocument();
    expect(meta.getAttribute('content')).toBe('#d6d8d5');

    // Classic Light -> Classic Dark (Auto -> Light -> Dark)
    fireEvent.click(themeBtn);
    expect(meta.getAttribute('content')).toBe('#d6d8d5');
    fireEvent.click(themeBtn);
    expect(container.querySelector('.app-viewport.skin-classic[data-skin="classic"][data-theme="dark"]')).toBeInTheDocument();
    expect(meta.getAttribute('content')).toBe('#1b1d1c');

    // Classic -> Liquid wraps cleanly back to default
    fireEvent.click(skinBtn);
    expect(skinBtn).toHaveTextContent('Liquid');
    expect(document.documentElement.dataset.skin).toBe('liquid');
    expect(meta.getAttribute('content')).toBe('#232a30');

    // Switch back to Classic and verify persistence across remount
    fireEvent.click(skinBtn);
    fireEvent.click(skinBtn);
    expect(skinBtn).toHaveTextContent('Classic');
    unmount();

    const remounted = render(<App />);
    expect(screen.getByRole('button', { name: /Skin:/i })).toHaveTextContent('Classic');
    expect(remounted.container.querySelector('.app-viewport.skin-classic[data-skin="classic"][data-theme="dark"]')).toBeInTheDocument();
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#1b1d1c');
  });

  it('toggles RCL and STO (SHIFT+RCL) off cleanly on second press and displays single-glance LCD Memory Overlay', () => {
    const { result } = renderHook(() => useCalculator());

    act(() => {
      result.current.setExprLatex('1+2');
    });

    // RCL toggles on and off
    act(() => {
      result.current.pressKey('RCL');
    });
    expect(result.current.rclPending).toBe(true);
    expect(result.current.stoPending).toBe(false);

    act(() => {
      result.current.pressKey('RCL');
    });
    expect(result.current.rclPending).toBe(false);
    expect(result.current.exprLatex).toBe('1+2');

    // SHIFT + RCL (STO) toggles on and off
    act(() => {
      result.current.pressKey('SHIFT');
    });
    act(() => {
      result.current.pressKey('RCL');
    });
    expect(result.current.stoPending).toBe(true);
    expect(result.current.rclPending).toBe(false);

    act(() => {
      result.current.pressKey('SHIFT');
    });
    act(() => {
      result.current.pressKey('RCL');
    });
    expect(result.current.stoPending).toBe(false);
    expect(result.current.exprLatex).toBe('1+2');

    // AC cancels pending STO/RCL without wiping expression
    act(() => {
      result.current.pressKey('RCL');
    });
    expect(result.current.rclPending).toBe(true);
    act(() => {
      result.current.pressKey('AC');
    });
    expect(result.current.rclPending).toBe(false);
    expect(result.current.exprLatex).toBe('1+2');

    // Full UI Memory Overlay shows all 10 registers & keeps <math-field> mounted
    const { container } = render(<App />);
    fireEvent.click(container.querySelector('[data-key="2"]')!);
    fireEvent.click(container.querySelector('[data-key="5"]')!);
    fireEvent.click(container.querySelector('[data-key="SHIFT"]')!);
    fireEvent.click(container.querySelector('[data-key="RCL"]')!);

    const stoOverlay = screen.getByTestId('lcd-memory-overlay');
    expect(stoOverlay).toHaveTextContent('STO ▸ Store to Variable');
    for (const reg of ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M', 'Ans']) {
      expect(stoOverlay).toHaveTextContent(reg);
    }
    // <math-field> stays mounted inside hidden workspace
    const mf = container.querySelector('math-field');
    expect(mf).toBeInTheDocument();

    // Store 25 into A via variable key (-)
    fireEvent.click(container.querySelector('[data-key="NEG"]')!);
    expect(screen.queryByTestId('lcd-memory-overlay')).not.toBeInTheDocument();

    // Open single-glance MEM overlay and verify A=25, Ans=25
    const memToggle = screen.getByRole('button', { name: 'Memory variables' });
    fireEvent.click(memToggle);
    const memOverlay = screen.getByTestId('lcd-memory-overlay');
    expect(memOverlay).toHaveTextContent('MEMORY');
    const tileA = memOverlay.querySelector('button[title*="A"]')!;
    expect(tileA).toHaveTextContent('A');
    expect(tileA).toHaveTextContent('25');
    const tileAns = memOverlay.querySelector('button[title*="Ans"]')!;
    expect(tileAns).toHaveTextContent('Ans');
    expect(tileAns).toHaveTextContent('25');

    // Clicking tile A recalls 25 cleanly and closes overlay
    fireEvent.click(tileA);
    expect(screen.queryByTestId('lcd-memory-overlay')).not.toBeInTheDocument();
    expect(screen.getByTestId('lcd-result')).toHaveTextContent('25');
  });

  it('implements post-eval LEFT=end / RIGHT=start and start<->end caret wrap-around teleporting while editing', () => {
    const { container } = render(<App />);
    const mf = container.querySelector('math-field') as unknown as {
      position: number;
      lastOffset: number;
      selectionIsCollapsed: boolean;
      executeCommand: (cmd: unknown) => boolean;
      getValue: () => string;
      setValue: (v: string) => void;
    };

    const execSpy = vi.fn(() => true);
    let pos = 2;
    Object.defineProperty(mf, 'position', {
      configurable: true,
      get: () => pos,
      set: (v: number) => {
        pos = v;
      },
    });
    Object.defineProperty(mf, 'lastOffset', {
      configurable: true,
      get: () => 4,
    });
    Object.defineProperty(mf, 'selectionIsCollapsed', {
      configurable: true,
      get: () => true,
    });
    mf.executeCommand = execSpy;

    // Type 1+23 and evaluate (=)
    fireEvent.click(container.querySelector('[data-key="1"]')!);
    fireEvent.click(container.querySelector('[data-key="ADD"]')!);
    fireEvent.click(container.querySelector('[data-key="2"]')!);
    fireEvent.click(container.querySelector('[data-key="3"]')!);
    fireEvent.click(container.querySelector('[data-key="EQ"]')!);
    expect(screen.getByTestId('lcd-result')).toHaveTextContent('24');

    // Post-eval physical ArrowLeft clears result and jumps to END
    execSpy.mockClear();
    fireEvent.keyDown(mf as unknown as Element, { key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(screen.queryByTestId('lcd-result')).not.toBeInTheDocument();
    expect(execSpy).toHaveBeenCalledWith('moveToMathfieldEnd');

    // Re-evaluate, then post-eval physical ArrowRight jumps to START
    fireEvent.click(container.querySelector('[data-key="EQ"]')!);
    execSpy.mockClear();
    fireEvent.keyDown(mf as unknown as Element, { key: 'ArrowRight', code: 'ArrowRight' });
    expect(screen.queryByTestId('lcd-result')).not.toBeInTheDocument();
    expect(execSpy).toHaveBeenCalledWith('moveToMathfieldStart');

    // Editing mode wrap-around: LEFT at position 0 teleports to end
    pos = 0;
    execSpy.mockClear();
    fireEvent.click(container.querySelector('[data-key="LEFT"]')!);
    expect(execSpy).toHaveBeenCalledWith('moveToMathfieldEnd');

    // Physical ArrowRight at position == lastOffset (4) teleports to start
    pos = 4;
    execSpy.mockClear();
    fireEvent.keyDown(mf as unknown as Element, { key: 'ArrowRight', code: 'ArrowRight' });
    expect(execSpy).toHaveBeenCalledWith('moveToMathfieldStart');

    // Interior offset (pos = 2) moves one step without teleporting
    pos = 2;
    execSpy.mockClear();
    fireEvent.click(container.querySelector('[data-key="LEFT"]')!);
    expect(execSpy).toHaveBeenCalledWith('moveToPreviousChar');
    execSpy.mockClear();
    fireEvent.keyDown(mf as unknown as Element, { key: 'ArrowRight', code: 'ArrowRight' });
    expect(execSpy).toHaveBeenCalledWith('moveToNextChar');
  });

  it('triggers a single Gboard-style 1ms haptic micro-tick once per tap or hold (never twice on hold)', () => {
    vi.useFakeTimers();
    const vibrateMock = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: vibrateMock,
    });

    const { container } = render(<App />);
    const btn7 = container.querySelector('[data-key="7"]')!;
    const dpadLeft = container.querySelector('[data-key="LEFT"]')!;

    fireEvent.pointerDown(btn7, { button: 0 });
    expect(vibrateMock).toHaveBeenCalledTimes(1);
    expect(vibrateMock).toHaveBeenLastCalledWith(1);

    fireEvent.pointerUp(btn7);
    fireEvent.click(btn7);
    expect(vibrateMock).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(dpadLeft, { button: 0 });
    expect(vibrateMock).toHaveBeenCalledTimes(2);
    expect(vibrateMock).toHaveBeenLastCalledWith(1);

    // Holding a key fires only the initial pointerdown 1ms tick (no second tick on tooltip)
    const sinBtn = container.querySelector('[data-key="SIN"]')!;
    fireEvent.pointerDown(sinBtn, { button: 0 });
    expect(vibrateMock).toHaveBeenCalledTimes(3);
    expect(vibrateMock).toHaveBeenLastCalledWith(1);

    act(() => {
      vi.advanceTimersByTime(440);
    });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    fireEvent.pointerUp(sinBtn);
    fireEvent.click(sinBtn);
    expect(vibrateMock).toHaveBeenCalledTimes(3);
  });

  it('suppresses Android soft keyboard popup on background/resume even with non-empty LCD', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('coarse'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const { container } = render(<App />);
    const mf = container.querySelector('math-field') as HTMLElement;
    expect(mf).toHaveAttribute('virtualkeyboardpolicy', 'manual');
    expect(mf).toHaveAttribute('math-virtual-keyboard-policy', 'manual');
    expect(mf).toHaveAttribute('inputmode', 'none');

    // Attach mock shadowRoot keyboard sink to verify enforceNoSoftKeyboard stamps it too
    const shadow = mf.attachShadow({ mode: 'open' });
    const sink = document.createElement('span');
    sink.setAttribute('contenteditable', 'true');
    shadow.appendChild(sink);

    // Populate non-empty expression
    fireEvent.click(container.querySelector('[data-key="8"]')!);
    fireEvent.click(container.querySelector('[data-key="ADD"]')!);
    fireEvent.click(container.querySelector('[data-key="9"]')!);

    const focusSpy = vi.spyOn(mf, 'focus');
    const blurSpy = vi.spyOn(mf, 'blur');

    // Simulate going to background
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    });
    fireEvent(document, new Event('visibilitychange'));
    expect(blurSpy).toHaveBeenCalled();
    expect(sink).toHaveAttribute('inputmode', 'none');
    expect(sink).toHaveAttribute('virtualkeyboardpolicy', 'manual');

    // Simulate resuming from app switcher / home screen
    focusSpy.mockClear();
    blurSpy.mockClear();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
    fireEvent(document, new Event('visibilitychange'));
    fireEvent(window, new Event('pageshow'));
    fireEvent(window, new Event('focus'));

    expect(focusSpy).not.toHaveBeenCalled();
    expect(blurSpy).toHaveBeenCalled();

    // Stray Android IME focusin during resume window is immediately blurred
    blurSpy.mockClear();
    fireEvent.focusIn(mf);
    expect(blurSpy).toHaveBeenCalled();
  });

  it('maps desktop physical keys accurately and shows pressed CSS class until keyup / window.blur', () => {
    expect(mapKeyboardEventToCasioKey({ key: '0', code: 'Digit0', ctrlKey: false, metaKey: false, altKey: false })).toBe('0');
    expect(mapKeyboardEventToCasioKey({ key: '9', code: 'Digit9', ctrlKey: false, metaKey: false, altKey: false })).toBe('9');
    expect(mapKeyboardEventToCasioKey({ key: '.', code: 'Period', ctrlKey: false, metaKey: false, altKey: false })).toBe('DOT');
    expect(mapKeyboardEventToCasioKey({ key: '+', code: 'Equal', ctrlKey: false, metaKey: false, altKey: false })).toBe('ADD');
    expect(mapKeyboardEventToCasioKey({ key: '-', code: 'Minus', ctrlKey: false, metaKey: false, altKey: false })).toBe('SUB');
    expect(mapKeyboardEventToCasioKey({ key: '*', code: 'Digit8', ctrlKey: false, metaKey: false, altKey: false })).toBe('MUL');
    expect(mapKeyboardEventToCasioKey({ key: '/', code: 'Slash', ctrlKey: false, metaKey: false, altKey: false })).toBe('DIV');
    expect(mapKeyboardEventToCasioKey({ key: 'Enter', code: 'Enter', ctrlKey: false, metaKey: false, altKey: false })).toBe('EQ');
    expect(mapKeyboardEventToCasioKey({ key: '=', code: 'Equal', ctrlKey: false, metaKey: false, altKey: false })).toBe('EQ');
    expect(mapKeyboardEventToCasioKey({ key: 'Backspace', code: 'Backspace', ctrlKey: false, metaKey: false, altKey: false })).toBe('DEL');
    expect(mapKeyboardEventToCasioKey({ key: 'Escape', code: 'Escape', ctrlKey: false, metaKey: false, altKey: false })).toBe('AC');
    expect(mapKeyboardEventToCasioKey({ key: '(', code: 'Digit9', ctrlKey: false, metaKey: false, altKey: false })).toBe('LPAREN');
    expect(mapKeyboardEventToCasioKey({ key: ')', code: 'Digit0', ctrlKey: false, metaKey: false, altKey: false })).toBe('RPAREN');
    expect(mapKeyboardEventToCasioKey({ key: '^', code: 'Digit6', ctrlKey: false, metaKey: false, altKey: false })).toBe('POW');
    expect(mapKeyboardEventToCasioKey({ key: 'ArrowLeft', code: 'ArrowLeft', ctrlKey: false, metaKey: false, altKey: false })).toBe('LEFT');
    expect(mapKeyboardEventToCasioKey({ key: 'ArrowRight', code: 'ArrowRight', ctrlKey: false, metaKey: false, altKey: false })).toBe('RIGHT');
    expect(mapKeyboardEventToCasioKey({ key: 'ArrowUp', code: 'ArrowUp', ctrlKey: false, metaKey: false, altKey: false })).toBe('UP');
    expect(mapKeyboardEventToCasioKey({ key: 'ArrowDown', code: 'ArrowDown', ctrlKey: false, metaKey: false, altKey: false })).toBe('DOWN');
    expect(mapKeyboardEventToCasioKey({ key: 'c', code: 'KeyC', ctrlKey: true, metaKey: false, altKey: false })).toBeNull();
    expect(mapKeyboardEventToCasioKey({ key: '7', code: 'Digit7', ctrlKey: false, metaKey: true, altKey: false })).toBeNull();

    const { container } = render(<App />);
    const btn7 = container.querySelector('[data-key="7"]')!;
    const btnAdd = container.querySelector('[data-key="ADD"]')!;
    const dpadLeft = container.querySelector('[data-key="LEFT"]')!;
    const replayPad = container.querySelector('.replay-dpad')!;

    fireEvent.keyDown(window, { key: '7', code: 'Digit7' });
    expect(btn7).toHaveClass('is-key-pressed');
    fireEvent.keyUp(window, { key: '7', code: 'Digit7' });
    expect(btn7).not.toHaveClass('is-key-pressed');

    // Shifted '+' where Shift is released before '=' keyup still clears via e.code
    fireEvent.keyDown(window, { key: '+', code: 'Equal' });
    expect(btnAdd).toHaveClass('is-key-pressed');
    fireEvent.keyUp(window, { key: '=', code: 'Equal' });
    expect(btnAdd).not.toHaveClass('is-key-pressed');

    // D-pad depresses on ArrowLeft and clears on window blur
    fireEvent.keyDown(window, { key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(dpadLeft).toHaveClass('is-key-pressed');
    expect(replayPad).toHaveClass('is-dpad-pressed');

    fireEvent(window, new Event('blur'));
    expect(dpadLeft).not.toHaveClass('is-key-pressed');
    expect(replayPad).not.toHaveClass('is-dpad-pressed');
  });

  it('renders math-styled SVG glyphs on INTEGRAL, DMS, NEG, SD, INV, MPLUS, ENG, RPAREN, CALC and balances SETUP/SOLVE/STO legends', () => {
    const { container } = render(<App />);

    const cell = (key: string) => container.querySelector(`[data-key="${key}"]`)!.parentElement!;

    // Non-overlapping derivative & widened integral SVGs + intermediate alpha ':' SVG
    expect(cell('INTEGRAL').querySelector('.key-primary svg.primary-glyph')?.getAttribute('viewBox')).toBe('0 0 35 18');
    expect(cell('INTEGRAL').querySelector('.legend-shift svg.legend-glyph')?.getAttribute('viewBox')).toBe('0 0 38 17');
    expect(cell('INTEGRAL').querySelector('.legend-alpha svg.legend-glyph')?.getAttribute('viewBox')).toBe('0 0 6.4 15');

    // Grouped DMS ring + ', ,,' prime commas matching upper-deck trig weight
    const dmsSvg = cell('DMS').querySelector('.key-primary svg.primary-glyph')!;
    expect(dmsSvg.getAttribute('viewBox')).toBe('0 0 31.2 17');
    const dmsCircle = dmsSvg.querySelectorAll('circle');
    expect(dmsCircle).toHaveLength(1);
    expect(dmsCircle[0]).toHaveAttribute('stroke-width', '1.62');
    expect(dmsSvg.querySelectorAll('path')).toHaveLength(3);

    // Math-style SVG legends & upper-deck keycap viewBoxes
    expect(cell('NEG').querySelector('.key-primary svg.primary-glyph')?.getAttribute('viewBox')).toBe('0 0 28 17');
    expect(cell('SD').querySelector('.key-primary svg.primary-glyph')?.getAttribute('viewBox')).toBe('0 0 32.5 17');
    expect(cell('INV').querySelector('.legend-shift svg.legend-glyph')).toBeInTheDocument();
    expect(cell('MPLUS').querySelector('.key-primary svg.primary-glyph')?.getAttribute('viewBox')).toBe('0 0 26.5 17');
    expect(cell('MPLUS').querySelector('.legend-shift svg.legend-glyph')?.getAttribute('viewBox')).toBe('0 0 23.5 15');
    expect(cell('ENG').querySelector('.legend-shift svg.legend-glyph')?.getAttribute('viewBox')).toBe('0 0 17 15');
    expect(cell('RPAREN').querySelector('.legend-shift svg.legend-glyph')).toBeInTheDocument();
    expect(cell('CALC').querySelector('.legend-alpha svg.legend-glyph')?.getAttribute('viewBox')).toBe('0 0 10.5 15');

    // SETUP / SOLVE / STO smaller-point word legends matching MODE/ON stroke weight
    expect(cell('MODE').querySelector('.legend-shift')).toHaveClass('legend-word-light');
    expect(cell('CALC').querySelector('.legend-shift')).toHaveClass('legend-word-light');
    expect(cell('RCL').querySelector('.legend-shift')).toHaveClass('legend-word-light');
    expect(cell('9').querySelector('.legend-shift')).not.toHaveClass('legend-word-light');
  });
});
