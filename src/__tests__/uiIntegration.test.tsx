import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';

describe('Casio Glass Calc UI Integration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('evaluates via keypad, toggles S<=>D, toggles ? hints, switches modes, uses History, and copies MathML', async () => {
    const writeMock = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write: writeMock },
    });

    const { container } = render(<App />);

    // Verify default COMP mode and Light Liquid Glass theme
    expect(screen.getByText('fx-570ES PLUS')).toBeInTheDocument();
    expect(container.querySelector('.theme-light')).toBeInTheDocument();

    // Compute 1 ÷ 3 =
    fireEvent.click(container.querySelector('[data-key="1"]')!);
    fireEvent.click(container.querySelector('[data-key="DIV"]')!);
    fireEvent.click(container.querySelector('[data-key="3"]')!);
    fireEvent.click(container.querySelector('[data-key="EQ"]')!);

    await waitFor(() => {
      expect(screen.getByTestId('lcd-result')).toBeInTheDocument();
    });
    expect(screen.getByTestId('lcd-result').textContent).toContain('1');
    expect(screen.getByTestId('lcd-result').textContent).toContain('3');

    // Toggle S<=>D to decimal
    fireEvent.click(container.querySelector('[data-key="SD"]')!);
    expect(screen.getByTestId('lcd-result').textContent).toContain('0.3333333333');

    // Toggle back to exact
    fireEvent.click(container.querySelector('[data-key="SD"]')!);
    expect(screen.getByTestId('lcd-result').textContent).not.toContain('0.3333333333');

    // Copy Math for OneNote
    fireEvent.click(screen.getByText('Copy Math'));
    await waitFor(() => {
      expect(writeMock).toHaveBeenCalledTimes(1);
    });

    // Discoverability Hint Toggle (?)
    fireEvent.click(screen.getByRole('button', { name: '?' }));
    expect(screen.getByText('Plug in values')).toBeInTheDocument();
    expect(screen.getByText('Exact ↔ Decimal')).toBeInTheDocument();

    // Theme, Skin & Compact toggles
    const themeBtn = screen.getByRole('button', { name: /Theme mode:/i });
    expect(themeBtn).toHaveTextContent('Auto');
    fireEvent.click(themeBtn); // Auto -> Light
    expect(themeBtn).toHaveTextContent('Light');
    expect(container.querySelector('.theme-light')).toBeInTheDocument();
    fireEvent.click(themeBtn); // Light -> Dark
    expect(themeBtn).toHaveTextContent('Dark');
    expect(container.querySelector('.theme-dark')).toBeInTheDocument();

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

    fireEvent.click(screen.getByRole('button', { name: 'Mini' }));
    expect(container.querySelector('.calc-shell.is-compact')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect(container.querySelector('.calc-shell.is-compact')).not.toBeInTheDocument();

    // History drawer opens and re-inserts
    fireEvent.click(screen.getByRole('button', { name: /Hist \(1\)/i }));
    expect(screen.getByRole('dialog', { name: 'Calculation History' })).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Re-insert expression'));
    expect(screen.queryByRole('dialog', { name: 'Calculation History' })).not.toBeInTheDocument();

    // MODE menu shows authentic v1 active + Soon disabled modes
    fireEvent.click(container.querySelector('[data-key="MODE"]')!);
    expect(screen.getByRole('menu', { name: 'MODE Menu' })).toBeInTheDocument();
    const cmplxBtn = screen.getByRole('button', { name: /2: CMPLX/i });
    expect(cmplxBtn).toBeDisabled();

    // Switch to 5: EQN
    fireEvent.click(screen.getByRole('button', { name: /5: EQN/i }));
    expect(screen.getByRole('menu', { name: 'EQN Type' })).toBeInTheDocument();
  });
});
