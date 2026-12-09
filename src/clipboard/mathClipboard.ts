import temml from 'temml';

export type CopyPayloadMode = 'equation' | 'result';

export interface MathClipboardPayload {
  html: string;
  plain: string;
  latex: string;
}

export function normalizeLatexForTemml(latex: string): string {
  return latex
    .replace(/\\Ans(?![a-zA-Z])/g, '\\mathrm{Ans}')
    .replace(/\\exponentialE/g, 'e')
    .replace(/\\imaginaryI/g, 'i')
    .replace(/\\placeholder\{\}/g, '\\square')
    .replace(/\\placeholder\{([^}]*)\}/g, '$1')
    .replace(/\\mathbf\{([CP])\}/g, '\\mathrm{$1}')
    .replace(/RanInt\\#/g, 'RanInt\\#')
    .replace(/Ran\\#/g, 'Ran\\#')
    .trim();
}

export function latexToPlainFallback(latex: string): string {
  return latex
    .replace(/\\Ans(?![a-zA-Z])/g, 'Ans')
    .replace(/\\left\|/g, '|')
    .replace(/\\right\|/g, '|')
    .replace(/\\left\(/g, '(')
    .replace(/\\right\)/g, ')')
    .replace(/\\left\./g, '')
    .replace(/\\right\./g, '')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\cdot/g, '·')
    .replace(/\\pi/g, 'π')
    .replace(/\\exponentialE/g, 'e')
    .replace(/\\sqrt\[([^\]]+)\]\{([^}]+)\}/g, '$1√($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\sqrt([0-9a-zA-Z])/g, '√($1)')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\frac\{([^}]+)\}([0-9a-zA-Z])/g, '($1)/($2)')
    .replace(/\\frac([0-9a-zA-Z])\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\frac([0-9a-zA-Z])([0-9a-zA-Z])/g, '($1)/($2)')
    .replace(/\\operatorname\{([^}]+)\}/g, '$1')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1')
    .replace(/\\mathbf\{([^}]+)\}/g, '$1')
    .replace(/\\,/g, ' ')
    .replace(/\^{\s*\\circ\s*}/g, '°')
    .replace(/\^\\circ/g, '°')
    .replace(/\^{\s*\\mathrm\{r\}\s*}/g, 'ʳ')
    .replace(/\^{\s*\\mathrm\{g\}\s*}/g, 'ᵍ')
    .replace(/\\bar\{([^}]+)\}/g, '$1̄')
    .replace(/\\hat\{([^}]+)\}/g, '$1̂')
    .replace(/\\triangleright/g, '▸')
    .replace(/[{}]/g, '')
    .replace(/\\/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function renderLatexToMathML(latex: string): string {
  const clean = normalizeLatexForTemml(latex || '0');
  const raw = temml.renderToString(clean, {
    xml: true,
    displayMode: false,
    annotate: false,
    throwOnError: false,
    strict: false,
  });
  const match = /<math[\s\S]*<\/math>/.exec(raw);
  const mathml = match ? match[0] : raw;
  if (!mathml.includes('xmlns="http://www.w3.org/1998/Math/MathML"')) {
    return mathml.replace('<math', '<math xmlns="http://www.w3.org/1998/Math/MathML"');
  }
  return mathml;
}

export function buildMathClipboardPayload(params: {
  mode: CopyPayloadMode;
  expressionLatex: string;
  expressionPlain?: string;
  resultLatex: string;
  resultPlain: string;
}): MathClipboardPayload {
  const hasExpr = params.expressionLatex.trim().length > 0;
  const combinedLatex =
    params.mode === 'equation' && hasExpr
      ? `${params.expressionLatex} = ${params.resultLatex}`
      : params.resultLatex;

  const exprPlain = params.expressionPlain?.trim() || latexToPlainFallback(params.expressionLatex);
  const combinedPlain =
    params.mode === 'equation' && exprPlain.length > 0
      ? `${exprPlain} = ${params.resultPlain}`
      : params.resultPlain;

  const html = renderLatexToMathML(combinedLatex);

  return {
    html,
    plain: combinedPlain,
    latex: combinedLatex,
  };
}

export async function writeMathToClipboard(payload: MathClipboardPayload): Promise<'rich' | 'plain'> {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (!nav?.clipboard) {
    throw new Error('Clipboard API unavailable in this environment');
  }

  if (typeof ClipboardItem !== 'undefined' && typeof nav.clipboard.write === 'function') {
    const item = new ClipboardItem({
      'text/html': new Blob([payload.html], { type: 'text/html' }),
      'text/plain': new Blob([payload.plain], { type: 'text/plain' }),
    });
    await nav.clipboard.write([item]);
    return 'rich';
  }

  if (typeof nav.clipboard.writeText === 'function') {
    await nav.clipboard.writeText(payload.plain);
    return 'plain';
  }

  throw new Error('Clipboard write methods unavailable');
}
