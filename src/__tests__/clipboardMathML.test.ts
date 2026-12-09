import { describe, expect, it, vi } from 'vitest';
import {
  buildMathClipboardPayload,
  renderLatexToMathML,
  writeMathToClipboard,
} from '../clipboard/mathClipboard';

describe('OneNote Native MathML Clipboard Payload', () => {
  it('renders clean standard Presentation MathML with W3C namespace via Temml', () => {
    const mathml = renderLatexToMathML('\\frac{\\sqrt{2}}{2}');
    expect(mathml.startsWith('<math xmlns="http://www.w3.org/1998/Math/MathML"')).toBe(true);
    expect(mathml.endsWith('</math>')).toBe(true);
    expect(mathml).toContain('<mfrac>');
    expect(mathml).toContain('<msqrt>');
    // Ensure no KaTeX/HTML annotation clutter leaks into OneNote MathML
    expect(mathml).not.toContain('<annotation');
    expect(mathml).not.toContain('katex');
  });

  it('builds equation (expr = result) and result-only payloads with plain-text fallback', () => {
    const eqPayload = buildMathClipboardPayload({
      mode: 'equation',
      expressionLatex: '\\frac{1}{3}+\\frac{1}{6}',
      resultLatex: '\\frac{1}{2}',
      resultPlain: '1/2',
    });
    expect(eqPayload.html).toContain('xmlns="http://www.w3.org/1998/Math/MathML"');
    expect(eqPayload.html).toContain('<mo>=</mo>');
    expect(eqPayload.plain).toBe('(1)/(3)+(1)/(6) = 1/2');

    const unbracedPayload = buildMathClipboardPayload({
      mode: 'equation',
      expressionLatex: '\\frac13+\\frac16',
      resultLatex: '\\frac{1}{2}',
      resultPlain: '1/2',
    });
    expect(unbracedPayload.plain).toBe('(1)/(3)+(1)/(6) = 1/2');
    expect(unbracedPayload.html).toContain('<mfrac><mn>1</mn><mn>3</mn></mfrac>');

    const resPayload = buildMathClipboardPayload({
      mode: 'result',
      expressionLatex: '\\frac{1}{3}+\\frac{1}{6}',
      resultLatex: '\\frac{1}{2}',
      resultPlain: '1/2',
    });
    expect(resPayload.html).not.toContain('<mo>=</mo>');
    expect(resPayload.plain).toBe('1/2');
  });

  it('writes dual text/html (MathML) and text/plain ClipboardItem to navigator.clipboard.write', async () => {
    const writeMock = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { write: writeMock },
    });

    const payload = buildMathClipboardPayload({
      mode: 'equation',
      expressionLatex: '\\sin(30)',
      expressionPlain: 'sin(30)',
      resultLatex: '\\frac{1}{2}',
      resultPlain: '1/2',
    });

    const kind = await writeMathToClipboard(payload);
    expect(kind).toBe('rich');
    expect(writeMock).toHaveBeenCalledTimes(1);

    const writtenItems = (writeMock.mock.calls[0] as unknown as [ClipboardItem[]])[0];
    expect(writtenItems[0].types).toContain('text/html');
    expect(writtenItems[0].types).toContain('text/plain');

    const htmlBlob = await writtenItems[0].getType('text/html');
    const plainBlob = await writtenItems[0].getType('text/plain');
    const htmlText = await htmlBlob.text();
    const plainText = await plainBlob.text();

    expect(htmlText).toContain('<math xmlns="http://www.w3.org/1998/Math/MathML"');
    expect(plainText).toBe('sin(30) = 1/2');
  });
});
