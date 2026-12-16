import type { MathGlyphName } from '../components/MathKeyGlyph';

export type CasioKeyId =
  | 'SHIFT'
  | 'ALPHA'
  | 'MODE'
  | 'ON'
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'CALC'
  | 'INTEGRAL'
  | 'INV'
  | 'LOG_BASE'
  | 'FRAC'
  | 'SQRT'
  | 'SQR'
  | 'POW'
  | 'LOG'
  | 'LN'
  | 'NEG'
  | 'DMS'
  | 'HYP'
  | 'SIN'
  | 'COS'
  | 'TAN'
  | 'RCL'
  | 'ENG'
  | 'LPAREN'
  | 'RPAREN'
  | 'SD'
  | 'MPLUS'
  | '7'
  | '8'
  | '9'
  | 'DEL'
  | 'AC'
  | '4'
  | '5'
  | '6'
  | 'MUL'
  | 'DIV'
  | '1'
  | '2'
  | '3'
  | 'ADD'
  | 'SUB'
  | '0'
  | 'DOT'
  | 'EXP10'
  | 'ANS'
  | 'EQ';

export interface CasioKeySpec {
  id: CasioKeyId;
  primary: string;
  primaryGlyph?: MathGlyphName;
  shift?: string;
  shiftGlyph?: MathGlyphName;
  alpha?: string;
  alphaGlyph?: MathGlyphName;
  hint: string;
  detail: string;
  variant?: 'default' | 'num' | 'action' | 'shift' | 'alpha' | 'mode' | 'equals' | 'ans';
  varLetter?: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'X' | 'Y' | 'M';
}

export const FLANK_LEFT_KEYS: CasioKeySpec[] = [
  {
    id: 'CALC',
    primary: 'CALC',
    shift: 'SOLVE',
    alpha: '=',
    alphaGlyph: 'alphaEq',
    hint: 'Plug in values',
    detail: 'Primary: Prompt for variables in expression · SHIFT: Numerical root solver (SOLVE) · ALPHA: Insert =',
  },
  {
    id: 'INTEGRAL',
    primary: '∫□dx',
    primaryGlyph: 'integral',
    shift: 'd/dx',
    shiftGlyph: 'derivative',
    alpha: ':',
    alphaGlyph: 'alphaColon',
    hint: 'Definite ∫ / d/dx',
    detail: 'Primary: Definite integral ∫ₐᵇ f(X) dX · SHIFT: Numerical derivative d/dX at X',
  },
];

export const FLANK_RIGHT_KEYS: CasioKeySpec[] = [
  {
    id: 'INV',
    primary: 'x⁻¹',
    primaryGlyph: 'inv',
    shift: 'x!',
    shiftGlyph: 'fact',
    hint: 'Reciprocal / n!',
    detail: 'Primary: Reciprocal (x⁻¹) · SHIFT: Factorial (x!)',
  },
  {
    id: 'LOG_BASE',
    primary: 'logₐ□',
    primaryGlyph: 'logBase',
    shift: 'Σ',
    shiftGlyph: 'sum',
    hint: 'Log base / Sum',
    detail: 'Primary: Custom-base log_b(x) · SHIFT: Summation Σ(f(X), a, b)',
  },
];

export const SCI_ROW_1: CasioKeySpec[] = [
  {
    id: 'FRAC',
    primary: '□/□',
    primaryGlyph: 'frac',
    shift: 'a □/□',
    shiftGlyph: 'mixedFrac',
    hint: 'Frac / Mixed',
    detail: 'Primary: Stacked fraction · SHIFT: Mixed fraction a b/c',
  },
  {
    id: 'SQRT',
    primary: '√□',
    primaryGlyph: 'sqrt',
    shift: '³√□',
    shiftGlyph: 'cbrt',
    hint: 'Square / Cube root',
    detail: 'Primary: Square root √ · SHIFT: Cube root ³√',
  },
  {
    id: 'SQR',
    primary: 'x²',
    primaryGlyph: 'sqr',
    shift: 'x³',
    shiftGlyph: 'cube',
    hint: 'Square / Cube',
    detail: 'Primary: Square (²) · SHIFT: Cube (³)',
  },
  {
    id: 'POW',
    primary: 'x^□',
    primaryGlyph: 'pow',
    shift: 'ⁿ√□',
    shiftGlyph: 'nthRoot',
    hint: 'Power / n-th root',
    detail: 'Primary: Exponent x^□ · SHIFT: n-th root ⁿ√□',
  },
  {
    id: 'LOG',
    primary: 'log',
    shift: '10^□',
    shiftGlyph: 'pow10',
    hint: 'Log₁₀ / 10ˣ',
    detail: 'Primary: Base-10 logarithm · SHIFT: 10 raised to x',
  },
  {
    id: 'LN',
    primary: 'ln',
    shift: 'e^□',
    shiftGlyph: 'powE',
    hint: 'Natural log / eˣ',
    detail: 'Primary: Base-e natural log · SHIFT: Exponential eˣ',
  },
];

export const SCI_ROW_2: CasioKeySpec[] = [
  {
    id: 'NEG',
    primary: '(-)',
    primaryGlyph: 'neg',
    alpha: 'A',
    hint: 'Negative / Var A',
    detail: 'Primary: Unary negative sign · ALPHA / STO: Variable A',
    varLetter: 'A',
  },
  {
    id: 'DMS',
    primary: "° ' ''",
    primaryGlyph: 'dms',
    alpha: 'B',
    hint: 'Deg·Min·Sec / B',
    detail: "Primary: Degrees-Minutes-Seconds ° ′ ″ · ALPHA / STO: Variable B",
    varLetter: 'B',
  },
  {
    id: 'HYP',
    primary: 'hyp',
    shift: 'Abs',
    alpha: 'C',
    hint: 'Hyperbolic / |x|',
    detail: 'Primary: Hyperbolic prefix (sinh/cosh/tanh) · SHIFT: Absolute value |x| · ALPHA / STO: Variable C',
    varLetter: 'C',
  },
  {
    id: 'SIN',
    primary: 'sin',
    shift: 'sin⁻¹',
    alpha: 'D',
    hint: 'Sine / Arcsine',
    detail: 'Primary: sin (or sinh after hyp) · SHIFT: sin⁻¹ · ALPHA / STO: Variable D',
    varLetter: 'D',
  },
  {
    id: 'COS',
    primary: 'cos',
    shift: 'cos⁻¹',
    alpha: 'E',
    hint: 'Cosine / Arccos',
    detail: 'Primary: cos (or cosh after hyp) · SHIFT: cos⁻¹ · ALPHA / STO: Variable E',
    varLetter: 'E',
  },
  {
    id: 'TAN',
    primary: 'tan',
    shift: 'tan⁻¹',
    alpha: 'F',
    hint: 'Tangent / Arctan',
    detail: 'Primary: tan (or tanh after hyp) · SHIFT: tan⁻¹ · ALPHA / STO: Variable F',
    varLetter: 'F',
  },
];

export const SCI_ROW_3: CasioKeySpec[] = [
  {
    id: 'RCL',
    primary: 'RCL',
    shift: 'STO',
    hint: 'Recall / Save A–F',
    detail: 'Primary: Recall variable A–F, X, Y, M · SHIFT (STO): Store current display/Ans to variable',
  },
  {
    id: 'ENG',
    primary: 'ENG',
    shift: '←',
    shiftGlyph: 'engLeft',
    hint: 'Eng notation ×10³ᵏ',
    detail: 'Primary: Shift exponent right by 10³ · SHIFT (←): Shift exponent left by 10³',
  },
  {
    id: 'LPAREN',
    primary: '(',
    shift: '%',
    hint: 'Open / Percent %',
    detail: 'Primary: Open parenthesis ( · SHIFT: Percent % (÷100)',
  },
  {
    id: 'RPAREN',
    primary: ')',
    shift: ',',
    shiftGlyph: 'comma',
    alpha: 'X',
    hint: 'Close / Comma / X',
    detail: 'Primary: Close ) · SHIFT: Comma , (Pol/Rec/RanInt) · ALPHA / STO: Variable X',
    varLetter: 'X',
  },
  {
    id: 'SD',
    primary: 'S⇔D',
    primaryGlyph: 'sd',
    shift: 'a b/c⇔d/c',
    shiftGlyph: 'abdc',
    alpha: 'Y',
    hint: 'Exact ↔ Decimal',
    detail: 'Primary: Toggle exact fraction/surd/π ↔ decimal · SHIFT: Toggle mixed a b/c ↔ improper d/c · ALPHA: Y',
    varLetter: 'Y',
  },
  {
    id: 'MPLUS',
    primary: 'M+',
    primaryGlyph: 'mPlus',
    shift: 'M-',
    shiftGlyph: 'mMinus',
    alpha: 'M',
    hint: 'Add to M / Var M',
    detail: 'Primary: Add value to independent memory M · SHIFT: Subtract from M · ALPHA / STO: Variable M',
    varLetter: 'M',
  },
];

export const MAIN_ROWS: CasioKeySpec[][] = [
  [
    { id: '7', primary: '7', hint: '7', detail: 'Digit 7', variant: 'num' },
    { id: '8', primary: '8', hint: '8', detail: 'Digit 8', variant: 'num' },
    { id: '9', primary: '9', shift: 'CLR', hint: '9 / Clear mem', detail: 'Digit 9 · SHIFT (CLR): Clear Setup / Memory / All', variant: 'num' },
    { id: 'DEL', primary: 'DEL', shift: 'INS', hint: 'Backspace', detail: 'Primary: Delete token at cursor · SHIFT: Insert mode', variant: 'action' },
    { id: 'AC', primary: 'AC', shift: 'OFF', hint: 'Clear / Off', detail: 'Primary: All Clear / Cancel · SHIFT (OFF): Sleep / Close PWA', variant: 'action' },
  ],
  [
    { id: '4', primary: '4', hint: '4', detail: 'Digit 4', variant: 'num' },
    { id: '5', primary: '5', hint: '5', detail: 'Digit 5', variant: 'num' },
    { id: '6', primary: '6', hint: '6', detail: 'Digit 6', variant: 'num' },
    { id: 'MUL', primary: '×', primaryGlyph: 'mul', shift: 'nPr', hint: 'Multiply / nPr', detail: 'Primary: Multiply × · SHIFT: Permutations nPr', variant: 'default' },
    { id: 'DIV', primary: '÷', primaryGlyph: 'div', shift: 'nCr', hint: 'Divide / nCr', detail: 'Primary: Divide ÷ · SHIFT: Combinations nCr', variant: 'default' },
  ],
  [
    { id: '1', primary: '1', shift: 'STAT', hint: '1 / STAT menu', detail: 'Digit 1 · SHIFT: STAT menu (Sum/Var/Reg/Distr) in STAT mode', variant: 'num' },
    { id: '2', primary: '2', hint: '2', detail: 'Digit 2', variant: 'num' },
    { id: '3', primary: '3', hint: '3', detail: 'Digit 3', variant: 'num' },
    { id: 'ADD', primary: '+', primaryGlyph: 'add', shift: 'Pol', hint: 'Add / Polar', detail: 'Primary: Add + · SHIFT: Pol(x, y) rectangular → polar', variant: 'default' },
    { id: 'SUB', primary: '−', primaryGlyph: 'sub', shift: 'Rec', hint: 'Subtract / Rect', detail: 'Primary: Subtract − · SHIFT: Rec(r, θ) polar → rectangular', variant: 'default' },
  ],
  [
    { id: '0', primary: '0', shift: 'Rnd', hint: '0 / Round', detail: 'Digit 0 · SHIFT: Rnd() rounds to current display format', variant: 'num' },
    { id: 'DOT', primary: '.', primaryGlyph: 'dot', shift: 'Ran#', alpha: 'RanInt', hint: 'Decimal / Random', detail: 'Decimal point · SHIFT: Ran# [0,1) · ALPHA: RanInt#(a,b)', variant: 'num' },
    { id: 'EXP10', primary: '×10ˣ', primaryGlyph: 'exp10', shift: 'π', alpha: 'e', hint: '×10ˣ / π / e', detail: 'Primary: Scientific ×10ˣ · SHIFT: π · ALPHA: Euler e', variant: 'num' },
    { id: 'ANS', primary: 'Ans', shift: 'DRG▸', hint: 'Last ans / DRG▸', detail: 'Primary: Last answer (Ans) · SHIFT (DRG▸): Angle unit override (° / r / g)', variant: 'ans' },
    { id: 'EQ', primary: '=', primaryGlyph: 'eq', shift: '≈', hint: 'Evaluate / ≈ Dec', detail: 'Primary: Evaluate expression · SHIFT (≈): Immediate decimal result', variant: 'equals' },
  ],
];

export const ALL_KEY_SPECS: Record<string, CasioKeySpec> = Object.fromEntries(
  [
    { id: 'SHIFT' as const, primary: 'SHIFT', hint: 'Yellow 2nd fn', detail: 'Activates yellow secondary key functions', variant: 'shift' as const },
    { id: 'ALPHA' as const, primary: 'ALPHA', hint: 'Red vars A–F', detail: 'Activates red variable letters A–F, X, Y, M and constants', variant: 'alpha' as const },
    { id: 'MODE' as const, primary: 'MODE', shift: 'SETUP', hint: 'Modes / Setup', detail: 'Primary: COMP / STAT / EQN / TABLE · SHIFT: Angle, MthIO/LineIO, Fix/Sci/Norm', variant: 'mode' as const },
    { id: 'ON' as const, primary: 'ON', hint: 'Wake / Reset', detail: 'Wakes calculator from sleep or resets active expression', variant: 'mode' as const },
    { id: 'UP' as const, primary: '▲', hint: 'Move / History', detail: 'Move cursor up or recall previous calculation', variant: 'default' as const },
    { id: 'DOWN' as const, primary: '▼', hint: 'Move / Next', detail: 'Move cursor down or step through results', variant: 'default' as const },
    { id: 'LEFT' as const, primary: '◀', hint: 'Cursor left', detail: 'Move cursor left into fraction, root, or exponent', variant: 'default' as const },
    { id: 'RIGHT' as const, primary: '▶', hint: 'Cursor right', detail: 'Move cursor right through expression', variant: 'default' as const },
    ...FLANK_LEFT_KEYS,
    ...FLANK_RIGHT_KEYS,
    ...SCI_ROW_1,
    ...SCI_ROW_2,
    ...SCI_ROW_3,
    ...MAIN_ROWS.flat(),
  ].map((k) => [k.id, k]),
);

export function mapKeyboardEventToCasioKey(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey'>,
): CasioKeyId | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (/^[0-9]$/.test(e.key)) return e.key as CasioKeyId;
  switch (e.key) {
    case '.':
      return 'DOT';
    case '+':
      return 'ADD';
    case '-':
    case '−':
      return 'SUB';
    case '*':
    case '×':
      return 'MUL';
    case '/':
    case '÷':
      return 'DIV';
    case 'Enter':
    case '=':
      return 'EQ';
    case 'Backspace':
    case 'Delete':
      return 'DEL';
    case 'Escape':
      return 'AC';
    case '(':
    case '%':
      return 'LPAREN';
    case ')':
    case ',':
      return 'RPAREN';
    case '^':
      return 'POW';
    case '!':
      return 'INV';
    case 'ArrowLeft':
      return 'LEFT';
    case 'ArrowRight':
      return 'RIGHT';
    case 'ArrowUp':
      return 'UP';
    case 'ArrowDown':
      return 'DOWN';
    default:
      return null;
  }
}
