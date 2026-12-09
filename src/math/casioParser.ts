import { CasioError } from './errors';
import type { VarName } from './types';

export type UnaryFnName =
  | 'sin'
  | 'cos'
  | 'tan'
  | 'asin'
  | 'acos'
  | 'atan'
  | 'sinh'
  | 'cosh'
  | 'tanh'
  | 'asinh'
  | 'acosh'
  | 'atanh'
  | 'log10'
  | 'ln'
  | 'sqrt'
  | 'abs'
  | 'rnd'
  | 'statP'
  | 'statQ'
  | 'statR'
  | 'statToT'
  | 'statXHat'
  | 'statXHat1'
  | 'statXHat2'
  | 'statYHat';

export type StatSymbolName =
  | 'n'
  | 'meanX'
  | 'popStdX'
  | 'sampStdX'
  | 'meanY'
  | 'popStdY'
  | 'sampStdY'
  | 'sumX'
  | 'sumX2'
  | 'sumY'
  | 'sumY2'
  | 'sumXY'
  | 'sumX3'
  | 'sumX2Y'
  | 'sumX4'
  | 'minX'
  | 'maxX'
  | 'q1'
  | 'med'
  | 'q3'
  | 'minY'
  | 'maxY'
  | 'regA'
  | 'regB'
  | 'regC'
  | 'regR';

export type CasioNode =
  | { type: 'number'; raw: string }
  | { type: 'const'; name: 'pi' | 'e' | 'ran' }
  | { type: 'var'; name: VarName | 'Ans' }
  | { type: 'statSymbol'; name: StatSymbolName }
  | { type: 'mixed'; whole: CasioNode; num: CasioNode; den: CasioNode }
  | { type: 'unary'; op: '+' | '-'; arg: CasioNode }
  | { type: 'postfix'; op: 'factorial' | 'percent'; arg: CasioNode }
  | { type: 'dms'; deg: CasioNode; min?: CasioNode; sec?: CasioNode }
  | { type: 'angleCast'; from: 'Rad' | 'Gra'; arg: CasioNode }
  | { type: 'binary'; op: '+' | '-' | '*' | '/' | 'impMul' | 'pow' | 'nPr' | 'nCr'; left: CasioNode; right: CasioNode }
  | { type: 'root'; index: CasioNode; arg: CasioNode }
  | { type: 'logBase'; base: CasioNode; arg: CasioNode }
  | { type: 'call'; fn: UnaryFnName; arg: CasioNode }
  | { type: 'call2'; fn: 'pol' | 'rec' | 'ranInt'; arg1: CasioNode; arg2: CasioNode }
  | { type: 'integral'; lower: CasioNode; upper: CasioNode; body: CasioNode; variable: VarName }
  | { type: 'derivative'; body: CasioNode; at: CasioNode; variable: VarName }
  | { type: 'sum'; lower: CasioNode; upper: CasioNode; body: CasioNode; variable: VarName }
  | { type: 'equation'; left: CasioNode; right: CasioNode };

type TokKind =
  | 'NUM'
  | 'IDENT'
  | 'CMD'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'LBRACE'
  | 'RBRACE'
  | 'LBRACK'
  | 'RBRACK'
  | 'BAR'
  | 'COMMA'
  | 'COLON'
  | 'EQ'
  | 'CARET'
  | 'UNDERSCORE'
  | 'THINSPACE'
  | 'PRIME'
  | 'DBLPRIME'
  | 'DEG'
  | 'EOF';

interface Token {
  kind: TokKind;
  value: string;
  pos: number;
}

const SINGLE_VARS = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M']);

const FUNCTION_COMMANDS: Record<string, UnaryFnName> = {
  '\\sin': 'sin',
  '\\cos': 'cos',
  '\\tan': 'tan',
  '\\arcsin': 'asin',
  '\\arccos': 'acos',
  '\\arctan': 'atan',
  '\\sinh': 'sinh',
  '\\cosh': 'cosh',
  '\\tanh': 'tanh',
  '\\arsinh': 'asinh',
  '\\arcosh': 'acosh',
  '\\artanh': 'atanh',
  '\\log': 'log10',
  '\\ln': 'ln',
  '\\sqrt': 'sqrt',
};

const IGNORE_CMD = new Set(['\\;', '\\:', '\\!', '\\quad', '\\qquad', '\\displaystyle', '\\textstyle']);

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = input
    .replace(/−/g, '-')
    .replace(/×/g, '\\times ')
    .replace(/÷/g, '\\div ')
    .replace(/π/g, '\\pi ')
    .replace(/√/g, '\\sqrt')
    .replace(/°/g, '^{\\circ}');

  while (i < s.length) {
    const ch = s[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Backslash LaTeX command
    if (ch === '\\') {
      const start = i;
      i++;
      if (i >= s.length) {
        throw new CasioError('Syntax ERROR', 'Trailing backslash', start);
      }
      const next = s[i];
      if (!/[a-zA-Z]/.test(next)) {
        i++;
        const cmd = s.slice(start, i);
        if (cmd === '\\,') {
          tokens.push({ kind: 'THINSPACE', value: cmd, pos: start });
        } else if (cmd === '\\{' || cmd === '\\}') {
          tokens.push({ kind: cmd === '\\{' ? 'LPAREN' : 'RPAREN', value: cmd, pos: start });
        } else if (cmd === '\\%') {
          tokens.push({ kind: 'OP', value: '%', pos: start });
        } else if (cmd === '\\|') {
          tokens.push({ kind: 'BAR', value: '|', pos: start });
        } else if (!IGNORE_CMD.has(cmd)) {
          tokens.push({ kind: 'CMD', value: cmd, pos: start });
        }
        continue;
      }
      while (i < s.length && /[a-zA-Z]/.test(s[i])) i++;
      const cmd = s.slice(start, i);

      // Handle \left and \right delimiters cleanly
      if (cmd === '\\left' || cmd === '\\right') {
        while (i < s.length && /\s/.test(s[i])) i++;
        if (i < s.length) {
          if (s[i] === '(' || s[i] === '[') {
            tokens.push({ kind: 'LPAREN', value: s[i], pos: start });
            i++;
            continue;
          }
          if (s[i] === ')' || s[i] === ']') {
            tokens.push({ kind: 'RPAREN', value: s[i], pos: start });
            i++;
            continue;
          }
          if (s[i] === '|') {
            tokens.push({ kind: 'BAR', value: '|', pos: start });
            i++;
            continue;
          }
          if (s[i] === '.') {
            i++;
            continue;
          }
          if (s.slice(i).startsWith('\\lvert')) {
            tokens.push({ kind: 'BAR', value: '|', pos: start });
            i += 6;
            continue;
          }
          if (s.slice(i).startsWith('\\rvert')) {
            tokens.push({ kind: 'BAR', value: '|', pos: start });
            i += 6;
            continue;
          }
          if (s.slice(i).startsWith('\\{')) {
            tokens.push({ kind: 'LPAREN', value: '(', pos: start });
            i += 2;
            continue;
          }
          if (s.slice(i).startsWith('\\}')) {
            tokens.push({ kind: 'RPAREN', value: ')', pos: start });
            i += 2;
            continue;
          }
        }
        continue;
      }

      if (cmd === '\\lvert' || cmd === '\\rvert') {
        tokens.push({ kind: 'BAR', value: '|', pos: start });
        continue;
      }

      if (IGNORE_CMD.has(cmd)) continue;

      if (cmd === '\\cdot' || cmd === '\\times' || cmd === '\\ast') {
        tokens.push({ kind: 'OP', value: '*', pos: start });
        continue;
      }
      if (cmd === '\\div') {
        tokens.push({ kind: 'OP', value: '/', pos: start });
        continue;
      }
      if (cmd === '\\exponentialE') {
        tokens.push({ kind: 'IDENT', value: 'e', pos: start });
        continue;
      }
      if (cmd === '\\Ans') {
        tokens.push({ kind: 'IDENT', value: 'Ans', pos: start });
        continue;
      }
      if (cmd === '\\dfrac' || cmd === '\\tfrac') {
        tokens.push({ kind: 'CMD', value: '\\frac', pos: start });
        continue;
      }
      if (cmd === '\\operatorname' || cmd === '\\text' || cmd === '\\mathrm' || cmd === '\\mathbf') {
        while (i < s.length && /\s/.test(s[i])) i++;
        if (s[i] === '{') {
          i++;
          let depth = 1;
          const innerStart = i;
          while (i < s.length && depth > 0) {
            if (s[i] === '{') depth++;
            else if (s[i] === '}') depth--;
            i++;
          }
          const inner = s.slice(innerStart, i - 1).trim();
          if ((cmd === '\\operatorname' || cmd === '\\mathbf') && (inner === 'P' || inner === 'nPr')) {
            tokens.push({ kind: 'IDENT', value: 'nPr', pos: start });
          } else if ((cmd === '\\operatorname' || cmd === '\\mathbf') && (inner === 'C' || inner === 'nCr')) {
            tokens.push({ kind: 'IDENT', value: 'nCr', pos: start });
          } else if (cmd === '\\mathrm' && inner === 'r') {
            tokens.push({ kind: 'IDENT', value: 'drg_r', pos: start });
          } else if (cmd === '\\mathrm' && inner === 'g') {
            tokens.push({ kind: 'IDENT', value: 'drg_g', pos: start });
          } else {
            tokens.push({ kind: 'IDENT', value: inner, pos: start });
          }
          continue;
        }
      }

      tokens.push({ kind: 'CMD', value: cmd, pos: start });
      continue;
    }

    // Number literal (digits + optional decimal point; scientific notation via 10^ or E handled cleanly)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < s.length && /[0-9]/.test(s[i + 1]))) {
      const start = i;
      while (i < s.length && /[0-9]/.test(s[i])) i++;
      if (i < s.length && s[i] === '.') {
        i++;
        while (i < s.length && /[0-9]/.test(s[i])) i++;
      }
      tokens.push({ kind: 'NUM', value: s.slice(start, i), pos: start });
      continue;
    }

    if (ch === '.') {
      throw new CasioError('Syntax ERROR', 'Standalone decimal point', i);
    }

    if (/[a-zA-Z]/.test(ch)) {
      const start = i;
      // Recognize multi-letter plain identifiers if user typed sin, cos, Ans, Pol, etc.
      const rest = s.slice(i);
      if (/^Ans(?![a-zA-Z])/.test(rest)) {
        i += 3;
        tokens.push({ kind: 'IDENT', value: 'Ans', pos: start });
        continue;
      }
      const wordMatch = /^(Ans|Pol|Rec|RanInt#|Ran#|Rnd|asinh|acosh|atanh|arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|log|ln|nPr|nCr|pi|dx|dX|dt)\b/.exec(
        rest,
      );
      if (wordMatch) {
        const w = wordMatch[1];
        i += w.length;
        if (w === 'pi') tokens.push({ kind: 'CMD', value: '\\pi', pos: start });
        else if (w === 'sin' || w === 'cos' || w === 'tan' || w === 'sinh' || w === 'cosh' || w === 'tanh' || w === 'arcsin' || w === 'arccos' || w === 'arctan' || w === 'asinh' || w === 'acosh' || w === 'atanh' || w === 'log' || w === 'ln') {
          tokens.push({ kind: 'CMD', value: `\\${w}`, pos: start });
        } else {
          tokens.push({ kind: 'IDENT', value: w, pos: start });
        }
        continue;
      }
      i++;
      tokens.push({ kind: 'IDENT', value: ch, pos: start });
      continue;
    }

    switch (ch) {
      case '+':
      case '-':
      case '*':
      case '/':
      case '!':
      case '%':
        tokens.push({ kind: 'OP', value: ch, pos: i });
        i++;
        break;
      case '^':
        tokens.push({ kind: 'CARET', value: '^', pos: i });
        i++;
        break;
      case '_':
        tokens.push({ kind: 'UNDERSCORE', value: '_', pos: i });
        i++;
        break;
      case '(':
        tokens.push({ kind: 'LPAREN', value: '(', pos: i });
        i++;
        break;
      case ')':
        tokens.push({ kind: 'RPAREN', value: ')', pos: i });
        i++;
        break;
      case '{':
        tokens.push({ kind: 'LBRACE', value: '{', pos: i });
        i++;
        break;
      case '}':
        tokens.push({ kind: 'RBRACE', value: '}', pos: i });
        i++;
        break;
      case '[':
        tokens.push({ kind: 'LBRACK', value: '[', pos: i });
        i++;
        break;
      case ']':
        tokens.push({ kind: 'RBRACK', value: ']', pos: i });
        i++;
        break;
      case '|':
        tokens.push({ kind: 'BAR', value: '|', pos: i });
        i++;
        break;
      case ',':
        tokens.push({ kind: 'COMMA', value: ',', pos: i });
        i++;
        break;
      case ':':
        tokens.push({ kind: 'COLON', value: ':', pos: i });
        i++;
        break;
      case '=':
        tokens.push({ kind: 'EQ', value: '=', pos: i });
        i++;
        break;
      case "'":
        if (s[i + 1] === "'") {
          tokens.push({ kind: 'DBLPRIME', value: "''", pos: i });
          i += 2;
        } else {
          tokens.push({ kind: 'PRIME', value: "'", pos: i });
          i++;
        }
        break;
      case '"':
        tokens.push({ kind: 'DBLPRIME', value: '"', pos: i });
        i++;
        break;
      default:
        throw new CasioError('Syntax ERROR', `Unexpected character '${ch}'`, i);
    }
  }

  tokens.push({ kind: 'EOF', value: '', pos: i });
  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private idx = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.idx + offset, this.tokens.length - 1)];
  }

  private next(): Token {
    const t = this.peek();
    if (this.idx < this.tokens.length - 1) this.idx++;
    return t;
  }

  private expect(kind: TokKind, msg?: string): Token {
    const t = this.peek();
    if (t.kind !== kind) {
      throw new CasioError('Syntax ERROR', msg ?? `Expected ${kind}`, t.pos);
    }
    return this.next();
  }

  private consumeBraceGroup(): CasioNode {
    this.expect('LBRACE', 'Expected {');
    if (this.peek().kind === 'RBRACE') {
      throw new CasioError('Syntax ERROR', 'Empty expression inside braces', this.peek().pos);
    }
    const expr = this.parseExpression(0);
    this.expect('RBRACE', 'Missing closing }');
    return expr;
  }

  private consumeSingleArgOrBraced(): CasioNode {
    if (this.peek().kind === 'LBRACE') {
      return this.consumeBraceGroup();
    }
    if (this.peek().kind === 'OP' && (this.peek().value === '-' || this.peek().value === '+')) {
      const sign = this.next().value as '+' | '-';
      const inner = this.consumeSingleArgOrBraced();
      return { type: 'unary', op: sign, arg: inner };
    }
    const t = this.next();
    if (t.kind === 'NUM') return { type: 'number', raw: t.value };
    if (t.kind === 'IDENT') return this.identToNode(t);
    if (t.kind === 'CMD' && t.value === '\\pi') return { type: 'const', name: 'pi' };
    throw new CasioError('Syntax ERROR', 'Expected exponent or subscript argument', t.pos);
  }

  /**
   * Consumes a LaTeX macro argument (\frac, \sqrt, etc.) which may omit braces for a single character,
   * e.g. MathLive serializes \frac{1}{3} as \frac13 and \sqrt{2} as \sqrt2.
   */
  private consumeLatexArg(): CasioNode {
    if (this.peek().kind === 'LBRACE') {
      return this.consumeBraceGroup();
    }
    const t = this.peek();
    if (t.kind === 'NUM') {
      if (t.value.length > 1 && !t.value.startsWith('.')) {
        const firstDigit = t.value[0];
        this.tokens[this.idx] = { kind: 'NUM', value: t.value.slice(1), pos: t.pos + 1 };
        return { type: 'number', raw: firstDigit };
      }
      this.next();
      return { type: 'number', raw: t.value };
    }
    if (t.kind === 'IDENT') {
      this.next();
      return this.identToNode(t);
    }
    if (t.kind === 'CMD' && t.value === '\\pi') {
      this.next();
      return { type: 'const', name: 'pi' };
    }
    if (t.kind === 'CMD' && t.value === '\\placeholder') {
      return this.parseCommand();
    }
    if (t.kind === 'CMD' && t.value === '\\sqrt') {
      return this.parseCommand();
    }
    throw new CasioError('Syntax ERROR', 'Expected { or single token argument', t.pos);
  }

  private normalizeVar(raw: string, pos: number): VarName {
    const upper = raw.toUpperCase();
    if (SINGLE_VARS.has(upper)) return upper as VarName;
    throw new CasioError('Syntax ERROR', `Expected variable, got ${raw}`, pos);
  }

  private identToNode(tok: Token): CasioNode {
    const v = tok.value;
    if (v === 'Ans') return { type: 'var', name: 'Ans' };
    if (v === 'e') return { type: 'const', name: 'e' };
    if (v === 'Ran#' || v === 'Ran\\#') return { type: 'const', name: 'ran' };
    if (v === 'n') return { type: 'statSymbol', name: 'n' };
    if (v === 'r') return { type: 'statSymbol', name: 'regR' };
    if (v === 'x' || v === 'X') return { type: 'var', name: 'X' };
    if (v === 'y' || v === 'Y') return { type: 'var', name: 'Y' };
    if (v === 'a' || v === 'A') return { type: 'var', name: 'A' };
    if (v === 'b' || v === 'B') return { type: 'var', name: 'B' };
    if (v === 'c' || v === 'C') return { type: 'var', name: 'C' };
    if (v === 'd' || v === 'D') return { type: 'var', name: 'D' };
    if (v === 'f' || v === 'F') return { type: 'var', name: 'F' };
    if (v === 'm' || v === 'M') return { type: 'var', name: 'M' };
    if (v === 'E') return { type: 'var', name: 'E' };
    throw new CasioError('Syntax ERROR', `Unknown symbol '${v}'`, tok.pos);
  }

  private startsImplicitOperand(tok: Token): boolean {
    if (tok.kind === 'THINSPACE') {
      // Allow thinspace before \frac (mixed handled separately) or operand
      return false;
    }
    if (tok.kind === 'NUM' || tok.kind === 'LPAREN' || tok.kind === 'LBRACE') return true;
    if (tok.kind === 'BAR') return false; // Closing | handled by abs parser
    if (tok.kind === 'IDENT') {
      return tok.value !== 'P' && tok.value !== 'C' && tok.value !== 'nPr' && tok.value !== 'nCr' && tok.value !== 'dX' && tok.value !== 'dx';
    }
    if (tok.kind === 'CMD') {
      if (tok.value === '\\placeholder') return true;
      if (tok.value === '\\pi' || tok.value === '\\frac' || tok.value === '\\bar' || tok.value === '\\sigma' || tok.value === '\\Sigma' || tok.value === '\\sum' || tok.value === '\\int') {
        return true;
      }
      return Boolean(FUNCTION_COMMANDS[tok.value]);
    }
    return false;
  }

  parseTopLevel(allowEquation: boolean): CasioNode {
    if (this.peek().kind === 'EOF') {
      throw new CasioError('Syntax ERROR', 'Empty expression');
    }
    const left = this.parseExpression(0);
    if (this.peek().kind === 'EQ') {
      if (!allowEquation) {
        throw new CasioError('Syntax ERROR', 'Unexpected =', this.peek().pos);
      }
      this.next();
      const right = this.parseExpression(0);
      if (this.peek().kind !== 'EOF') {
        throw new CasioError('Syntax ERROR', 'Unexpected tokens after equation', this.peek().pos);
      }
      return { type: 'equation', left, right };
    }
    if (this.peek().kind !== 'EOF') {
      throw new CasioError('Syntax ERROR', `Unexpected token '${this.peek().value}'`, this.peek().pos);
    }
    return left;
  }

  parseExpression(minPrec: number): CasioNode {
    let left = this.parsePrefix();

    while (true) {
      const tok = this.peek();

      // Skip stray thinspaces unless followed by \frac
      if (tok.kind === 'THINSPACE') {
        this.next();
        continue;
      }

      // 1. Postfix DMS: deg ' min '' sec (precedence 90)
      if (tok.kind === 'PRIME' && minPrec <= 90) {
        this.next();
        const minNode = this.parseExpression(91);
        let secNode: CasioNode | undefined;
        if (this.peek().kind === 'DBLPRIME' || this.peek().kind === 'PRIME') {
          this.next();
        }
        if (this.peek().kind === 'NUM') {
          secNode = this.parsePrimary();
          if (this.peek().kind === 'DBLPRIME' || this.peek().kind === 'PRIME') {
            this.next();
          }
        }
        left = { type: 'dms', deg: left, min: minNode, sec: secNode };
        continue;
      }

      // 2. Postfix ! or % (precedence 90)
      if (tok.kind === 'OP' && (tok.value === '!' || tok.value === '%') && minPrec <= 90) {
        this.next();
        left = { type: 'postfix', op: tok.value === '!' ? 'factorial' : 'percent', arg: left };
        continue;
      }

      // 3. Postfix Stat hat / ▸t: x \hat{y}, x \hat{x}, x \hat{x}_1, x \hat{x}_2, x \triangleright t (precedence 90)
      if (tok.kind === 'CMD' && tok.value === '\\hat' && minPrec <= 90) {
        this.next();
        const inner = this.peek().kind === 'LBRACE' ? (this.next(), this.next().value) : this.next().value;
        if (this.peek().kind === 'RBRACE') this.next();
        if (inner === 'y') {
          left = { type: 'call', fn: 'statYHat', arg: left };
          continue;
        }
        if (inner === 'x') {
          if (this.peek().kind === 'UNDERSCORE') {
            this.next();
            const subNode = this.consumeSingleArgOrBraced();
            if (subNode.type === 'number' && subNode.raw === '1') {
              left = { type: 'call', fn: 'statXHat1', arg: left };
              continue;
            }
            if (subNode.type === 'number' && subNode.raw === '2') {
              left = { type: 'call', fn: 'statXHat2', arg: left };
              continue;
            }
          }
          left = { type: 'call', fn: 'statXHat', arg: left };
          continue;
        }
        throw new CasioError('Syntax ERROR', `Unknown stat estimator \\hat{${inner}}`, tok.pos);
      }

      if (tok.kind === 'CMD' && tok.value === '\\triangleright' && minPrec <= 90) {
        this.next();
        if (this.peek().kind === 'IDENT' && this.peek().value === 't') {
          this.next();
          left = { type: 'call', fn: 'statToT', arg: left };
          continue;
        }
        throw new CasioError('Syntax ERROR', 'Expected t after ▸', tok.pos);
      }

      // 4. Power ^ (precedence 90, right-associative) — tighter than unary minus!
      if (tok.kind === 'CARET' && minPrec <= 90) {
        this.next();
        // Check for degree symbol ^{\circ} or unbraced ^\circ
        const isBracedCirc =
          this.peek().kind === 'LBRACE' &&
          this.peek(1).kind === 'CMD' &&
          this.peek(1).value === '\\circ' &&
          this.peek(2).kind === 'RBRACE';
        const isUnbracedCirc = this.peek().kind === 'CMD' && this.peek().value === '\\circ';
        if (isBracedCirc || isUnbracedCirc) {
          if (isBracedCirc) {
            this.next();
            this.next();
            this.next();
          } else {
            this.next();
          }
          let minNode: CasioNode | undefined;
          let secNode: CasioNode | undefined;
          if (this.peek().kind === 'NUM') {
            minNode = this.parsePrimary();
            if (this.peek().kind === 'PRIME') {
              this.next();
              if (this.peek().kind === 'NUM') {
                secNode = this.parsePrimary();
                if (this.peek().kind === 'DBLPRIME' || this.peek().kind === 'PRIME') this.next();
              }
            }
          }
          left = { type: 'dms', deg: left, min: minNode, sec: secNode };
          continue;
        }
        // Check for DRG▸ radian ^{\mathrm{r}} or gradian ^{\mathrm{g}} (braced or unbraced)
        const isBracedDrg =
          this.peek().kind === 'LBRACE' &&
          this.peek(1).kind === 'IDENT' &&
          (this.peek(1).value === 'drg_r' || this.peek(1).value === 'drg_g') &&
          this.peek(2).kind === 'RBRACE';
        const isUnbracedDrg =
          this.peek().kind === 'IDENT' && (this.peek().value === 'drg_r' || this.peek().value === 'drg_g');
        if (isBracedDrg || isUnbracedDrg) {
          let drgVal: string;
          if (isBracedDrg) {
            this.next();
            drgVal = this.next().value;
            this.next();
          } else {
            drgVal = this.next().value;
          }
          left = { type: 'angleCast', from: drgVal === 'drg_r' ? 'Rad' : 'Gra', arg: left };
          continue;
        }
        const right = this.consumeSingleArgOrBraced();
        left = { type: 'binary', op: 'pow', left, right };
        continue;
      }

      // 5. Combinatorics nPr / nCr (precedence 80)
      if (tok.kind === 'IDENT' && (tok.value === 'P' || tok.value === 'C' || tok.value === 'nPr' || tok.value === 'nCr') && minPrec <= 80) {
        // Distinguish variable C vs binary nCr: only binary if left exists and next token starts an operand AND token came from \operatorname{C} or nCr, OR wait:
        // In Casio, user key nCr inserts \operatorname{C} which tokenized as IDENT 'C'. Wait: variable C is ALPHA+hyp!
        // To avoid collision between variable C and nCr, our keypad inserts \mathbf{C} or \operatorname{C} ONLY when preceded by operand, or better:
        // Wait: in Casio, nCr displays as `C` (small bold/upright C) or `nCr`! Wait: if a user writes `5C2` or `5\operatorname{C}2` vs `2C` (2 * variable C):
        // If followed immediately by a number or `(` (like `5C2` or `5\operatorname{C}2`), wait: in algebra `AC` is A*C, `2C` is 2*C, while `5C2` has a right operand! Wait: `C(2)` could be C*2.
        // Let's handle this cleanly: keypad inserts `\operatorname{nCr}` / `\operatorname{nPr}` OR `\operatorname{C}`? Let's make keypad insert `\operatorname{P}` / `\operatorname{C}`? Even safer: let's preserve `\operatorname{P}` / `\operatorname{C}` with a distinct marker or token! Let's keep `nPr` / `nCr` unambiguous in tokenizer or recognize `n\operatorname{C}r` when `P`/`C` is between expressions! Wait: `2 C` at end of expression is `2 * C` (variable C). What if someone writes `2 C + 1`? That's `2 * C + 1`! So plain `P`/`C` followed by binary op or EOF is a variable (`var` `C`), whereas `nPr`/`nCr` is always combinatorics! What if someone writes `5\operatorname{C}2`? Let's emit `CMD` or distinct `IDENT` `'nCr'` from `\operatorname{nCr}` or `\mathbf{C}` if we want `C` display. Even better: in MathLive, `\mathbf{C}` displays as upright **C** (matching Casio's bold upright C/P!) while plain `C` is italic *C* (variable C)! That separates variable *C* and operator **C** both visually AND syntactically!
        if (tok.value === 'nPr' || tok.value === 'nCr') {
          this.next();
          const right = this.parseExpression(81);
          left = { type: 'binary', op: tok.value, left, right };
          continue;
        }
      }

      // 6. Implicit multiplication (precedence 70) — tighter than explicit * and / (50)!
      if (minPrec <= 70 && this.startsImplicitOperand(tok)) {
        const right = this.parseExpression(71);
        left = { type: 'binary', op: 'impMul', left, right };
        continue;
      }

      // 7. Explicit * / (precedence 50)
      if (tok.kind === 'OP' && (tok.value === '*' || tok.value === '/') && minPrec <= 50) {
        this.next();
        const right = this.parseExpression(51);
        left = { type: 'binary', op: tok.value, left, right };
        continue;
      }

      // 8. + / - (precedence 40)
      if (tok.kind === 'OP' && (tok.value === '+' || tok.value === '-') && minPrec <= 40) {
        this.next();
        const right = this.parseExpression(41);
        left = { type: 'binary', op: tok.value, left, right };
        continue;
      }

      break;
    }

    return left;
  }

  private parsePrefix(): CasioNode {
    const tok = this.peek();

    // Unary +/- at precedence 60 (weaker than power 90, implicit mul 70? Wait: -2pi -> (-2)*pi = -(2*pi), and -2^2 -> -(2^2) = -4!)
    if (tok.kind === 'OP' && (tok.value === '-' || tok.value === '+')) {
      this.next();
      const arg = this.parseExpression(60);
      return { type: 'unary', op: tok.value, arg };
    }

    return this.parsePrimary();
  }

  private parsePrimary(): CasioNode {
    const tok = this.peek();

    if (tok.kind === 'THINSPACE') {
      this.next();
      return this.parsePrimary();
    }

    // Number (plus check for Casio mixed fraction: INT \, \frac{a}{b})
    if (tok.kind === 'NUM') {
      this.next();
      const numNode: CasioNode = { type: 'number', raw: tok.value };
      if (
        !tok.value.includes('.') &&
        this.peek().kind === 'THINSPACE' &&
        this.peek(1).kind === 'CMD' &&
        this.peek(1).value === '\\frac'
      ) {
        this.next(); // thinspace
        this.next(); // \frac
        const num = this.consumeLatexArg();
        const den = this.consumeLatexArg();
        return { type: 'mixed', whole: numNode, num, den };
      }
      return numNode;
    }

    if (tok.kind === 'LPAREN') {
      this.next();
      if (this.peek().kind === 'RPAREN') {
        throw new CasioError('Syntax ERROR', 'Empty parentheses', this.peek().pos);
      }
      const expr = this.parseExpression(0);
      this.expect('RPAREN', 'Missing closing )');
      return expr;
    }

    if (tok.kind === 'LBRACE') {
      return this.consumeBraceGroup();
    }

    if (tok.kind === 'BAR') {
      this.next();
      const expr = this.parseExpression(0);
      this.expect('BAR', 'Missing closing |');
      return { type: 'call', fn: 'abs', arg: expr };
    }

    if (tok.kind === 'IDENT') {
      this.next();
      const v = tok.value;
      if (v === 'Pol' || v === 'Rec' || v === 'RanInt#' || v === 'RanInt\\#') {
        this.expect('LPAREN', `Expected ( after ${v}`);
        const arg1 = this.parseExpression(0);
        this.expect('COMMA', `Expected , in ${v}`);
        const arg2 = this.parseExpression(0);
        this.expect('RPAREN', `Missing ) in ${v}`);
        const fn = v === 'Pol' ? 'pol' : v === 'Rec' ? 'rec' : 'ranInt';
        return { type: 'call2', fn, arg1, arg2 };
      }
      if (v === 'Rnd') {
        const arg = this.parseCallArg();
        return { type: 'call', fn: 'rnd', arg };
      }
      if (v === 'P' || v === 'Q' || v === 'R') {
        if (this.peek().kind === 'LPAREN') {
          this.next();
          const arg = this.parseExpression(0);
          this.expect('RPAREN', `Missing ) in ${v}()`);
          const fn = v === 'P' ? 'statP' : v === 'Q' ? 'statQ' : 'statR';
          return { type: 'call', fn, arg };
        }
      }
      if (v === 'minX') return { type: 'statSymbol', name: 'minX' };
      if (v === 'maxX') return { type: 'statSymbol', name: 'maxX' };
      if (v === 'minY') return { type: 'statSymbol', name: 'minY' };
      if (v === 'maxY') return { type: 'statSymbol', name: 'maxY' };
      if (v === 'Med') return { type: 'statSymbol', name: 'med' };
      if (v === 'Q1') return { type: 'statSymbol', name: 'q1' };
      if (v === 'Q3') return { type: 'statSymbol', name: 'q3' };
      if (v === 'RegA') return { type: 'statSymbol', name: 'regA' };
      if (v === 'RegB') return { type: 'statSymbol', name: 'regB' };
      if (v === 'RegC') return { type: 'statSymbol', name: 'regC' };
      if ((v === 's' || v === 'S') && this.peek().kind === 'UNDERSCORE') {
        this.next();
        const sub = this.peek().kind === 'LBRACE' ? (this.next(), this.next().value) : this.next().value;
        if (this.peek().kind === 'RBRACE') this.next();
        if (sub.toLowerCase() === 'x') return { type: 'statSymbol', name: 'sampStdX' };
        if (sub.toLowerCase() === 'y') return { type: 'statSymbol', name: 'sampStdY' };
        throw new CasioError('Syntax ERROR', `Unknown s_${sub}`, tok.pos);
      }
      if ((v === 'Q') && this.peek().kind === 'UNDERSCORE') {
        this.next();
        const sub = this.consumeSingleArgOrBraced();
        if (sub.type === 'number' && sub.raw === '1') return { type: 'statSymbol', name: 'q1' };
        if (sub.type === 'number' && sub.raw === '3') return { type: 'statSymbol', name: 'q3' };
      }
      return this.identToNode(tok);
    }

    if (tok.kind === 'CMD') {
      return this.parseCommand();
    }

    throw new CasioError('Syntax ERROR', `Unexpected '${tok.value || 'end of input'}'`, tok.pos);
  }

  private parseCallArg(): CasioNode {
    if (this.peek().kind === 'LPAREN') {
      this.next();
      if (this.peek().kind === 'RPAREN') {
        throw new CasioError('Syntax ERROR', 'Empty function argument', this.peek().pos);
      }
      const expr = this.parseExpression(0);
      this.expect('RPAREN', 'Missing closing )');
      return expr;
    }
    return this.parseExpression(71);
  }

  private parseCommand(): CasioNode {
    const tok = this.next();
    const cmd = tok.value;

    if (cmd === '\\placeholder') {
      if (this.peek().kind === 'LBRACE') {
        this.next();
        if (this.peek().kind === 'RBRACE') {
          throw new CasioError('Syntax ERROR', 'Unfilled placeholder box', tok.pos);
        }
        const inner = this.parseExpression(0);
        this.expect('RBRACE');
        return inner;
      }
      throw new CasioError('Syntax ERROR', 'Unfilled placeholder box', tok.pos);
    }

    if (cmd === '\\pi') return { type: 'const', name: 'pi' };

    if (cmd === '\\frac') {
      // Check derivative syntax: \frac{d}{dX}(body)|_{X=a}
      if (
        this.peek().kind === 'LBRACE' &&
        this.peek(1).kind === 'IDENT' &&
        this.peek(1).value === 'd' &&
        this.peek(2).kind === 'RBRACE' &&
        this.peek(3).kind === 'LBRACE' &&
        this.peek(4).kind === 'IDENT' &&
        (this.peek(4).value === 'dX' || this.peek(4).value === 'dx')
      ) {
        this.next();
        this.next();
        this.next(); // {d}
        this.next();
        this.next();
        this.expect('RBRACE'); // {dX}
        const body = this.parseCallArg();
        this.expect('BAR', 'Expected |_{X=a} for derivative');
        this.expect('UNDERSCORE', 'Expected _{X=a} for derivative');
        this.expect('LBRACE');
        const vTok = this.expect('IDENT');
        const variable = this.normalizeVar(vTok.value, vTok.pos);
        this.expect('EQ');
        const at = this.parseExpression(0);
        this.expect('RBRACE');
        return { type: 'derivative', body, at, variable };
      }

      const num = this.consumeLatexArg();
      const den = this.consumeLatexArg();
      return { type: 'binary', op: '/', left: num, right: den };
    }

    if (cmd === '\\sqrt') {
      if (this.peek().kind === 'LBRACK') {
        this.next();
        const index = this.parseExpression(0);
        this.expect('RBRACK', 'Missing ] in nth root');
        const arg = this.consumeLatexArg();
        return { type: 'root', index, arg };
      }
      const arg = this.consumeLatexArg();
      return { type: 'call', fn: 'sqrt', arg };
    }

    if (cmd === '\\log' && this.peek().kind === 'UNDERSCORE') {
      this.next();
      const base = this.consumeSingleArgOrBraced();
      const arg = this.parseCallArg();
      return { type: 'logBase', base, arg };
    }

    if (cmd === '\\int') {
      this.expect('UNDERSCORE', 'Expected lower limit for integral');
      const lower = this.consumeSingleArgOrBraced();
      this.expect('CARET', 'Expected upper limit for integral');
      const upper = this.consumeSingleArgOrBraced();
      const body = this.peek().kind === 'LPAREN' ? this.parseCallArg() : this.parseExpression(0);
      while (this.peek().kind === 'THINSPACE') this.next();
      if (this.peek().kind === 'IDENT' && (this.peek().value === 'dX' || this.peek().value === 'dx')) {
        this.next();
      }
      return { type: 'integral', lower, upper, body: stripTrailingDx(body), variable: 'X' };
    }

    if (cmd === '\\sum') {
      this.expect('UNDERSCORE', 'Expected _{X=a} for summation');
      this.expect('LBRACE');
      const vTok = this.expect('IDENT');
      const variable = this.normalizeVar(vTok.value, vTok.pos);
      this.expect('EQ');
      const lower = this.parseExpression(0);
      this.expect('RBRACE');
      this.expect('CARET', 'Expected upper bound for summation');
      const upper = this.consumeSingleArgOrBraced();
      const body = this.parseCallArg();
      return { type: 'sum', lower, upper, body, variable };
    }

    // STAT symbols: \bar{x}, \bar{y}, \sigma_{x}, \Sigma x, etc.
    if (cmd === '\\bar') {
      this.expect('LBRACE');
      const v = this.expect('IDENT').value.toLowerCase();
      this.expect('RBRACE');
      if (v === 'x') return { type: 'statSymbol', name: 'meanX' };
      if (v === 'y') return { type: 'statSymbol', name: 'meanY' };
      throw new CasioError('Syntax ERROR', `Unknown \\bar{${v}}`, tok.pos);
    }

    if (cmd === '\\sigma') {
      this.expect('UNDERSCORE');
      const sub = this.peek().kind === 'LBRACE' ? (this.next(), this.next().value) : this.next().value;
      if (this.peek().kind === 'RBRACE') this.next();
      if (sub.toLowerCase() === 'x') return { type: 'statSymbol', name: 'popStdX' };
      if (sub.toLowerCase() === 'y') return { type: 'statSymbol', name: 'popStdY' };
      throw new CasioError('Syntax ERROR', `Unknown \\sigma_${sub}`, tok.pos);
    }

    if (cmd === '\\Sigma') {
      const target = this.expect('IDENT');
      const tv = target.value.toLowerCase();
      if (tv === 'x') {
        if (this.peek().kind === 'CARET') {
          this.next();
          const exp = this.consumeSingleArgOrBraced();
          if (exp.type === 'number' && exp.raw === '2') {
            if (this.peek().kind === 'IDENT' && this.peek().value.toLowerCase() === 'y') {
              this.next();
              return { type: 'statSymbol', name: 'sumX2Y' };
            }
            return { type: 'statSymbol', name: 'sumX2' };
          }
          if (exp.type === 'number' && exp.raw === '3') return { type: 'statSymbol', name: 'sumX3' };
          if (exp.type === 'number' && exp.raw === '4') return { type: 'statSymbol', name: 'sumX4' };
        }
        if (this.peek().kind === 'IDENT' && this.peek().value.toLowerCase() === 'y') {
          this.next();
          return { type: 'statSymbol', name: 'sumXY' };
        }
        return { type: 'statSymbol', name: 'sumX' };
      }
      if (tv === 'y') {
        if (this.peek().kind === 'CARET') {
          this.next();
          const exp = this.consumeSingleArgOrBraced();
          if (exp.type === 'number' && exp.raw === '2') return { type: 'statSymbol', name: 'sumY2' };
        }
        return { type: 'statSymbol', name: 'sumY' };
      }
      throw new CasioError('Syntax ERROR', `Unknown sum symbol \\Sigma ${tv}`, tok.pos);
    }

    if (cmd === '\\hat') {
      const target = this.peek().kind === 'LBRACE' ? (this.next(), this.next().value) : this.next().value;
      if (this.peek().kind === 'RBRACE') this.next();
      if (target === 'y') return { type: 'call', fn: 'statYHat', arg: { type: 'var', name: 'Ans' } };
      if (target === 'x') return { type: 'call', fn: 'statXHat', arg: { type: 'var', name: 'Ans' } };
    }

    const fn = FUNCTION_COMMANDS[cmd];
    if (fn) {
      // Check \sin^{-1}(...) or \sin^{2}(...)
      let expNode: CasioNode | null = null;
      if (this.peek().kind === 'CARET') {
        this.next();
        expNode = this.consumeSingleArgOrBraced();
      }
      const arg = this.parseCallArg();
      if (expNode) {
        if (
          expNode.type === 'unary' &&
          expNode.op === '-' &&
          expNode.arg.type === 'number' &&
          expNode.arg.raw === '1'
        ) {
          const invMap: Partial<Record<UnaryFnName, UnaryFnName>> = {
            sin: 'asin',
            cos: 'acos',
            tan: 'atan',
            sinh: 'asinh',
            cosh: 'acosh',
            tanh: 'atanh',
          };
          const invFn = invMap[fn];
          if (!invFn) throw new CasioError('Syntax ERROR', `Cannot invert ${cmd}`, tok.pos);
          return { type: 'call', fn: invFn, arg };
        }
        return { type: 'binary', op: 'pow', left: { type: 'call', fn, arg }, right: expNode };
      }
      return { type: 'call', fn, arg };
    }

    throw new CasioError('Syntax ERROR', `Unsupported command ${cmd}`, tok.pos);
  }
}

function stripTrailingDx(node: CasioNode): CasioNode {
  // Handle `f(X) * d * X` if `dX` wasn't separated by space
  if (node.type === 'binary' && node.op === 'impMul' && node.right.type === 'var' && node.right.name === 'X') {
    if (node.left.type === 'binary' && node.left.op === 'impMul' && node.left.right.type === 'var' && node.left.right.name === 'D') {
      return node.left.left;
    }
  }
  return node;
}

export function parseCasioLatex(input: string, options?: { allowEquation?: boolean }): CasioNode {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new CasioError('Syntax ERROR', 'Empty expression');
  }
  const tokens = tokenize(trimmed);
  const parser = new Parser(tokens);
  return parser.parseTopLevel(Boolean(options?.allowEquation));
}

export function extractVariables(node: CasioNode, bound = new Set<VarName>()): VarName[] {
  const found: VarName[] = [];
  const seen = new Set<VarName>();

  function visit(n: CasioNode, localBound: Set<VarName>): void {
    switch (n.type) {
      case 'var':
        if (n.name !== 'Ans' && !localBound.has(n.name) && !seen.has(n.name)) {
          seen.add(n.name);
          found.push(n.name);
        }
        break;
      case 'unary':
      case 'postfix':
      case 'call':
      case 'angleCast':
        visit(n.arg, localBound);
        break;
      case 'dms':
        visit(n.deg, localBound);
        if (n.min) visit(n.min, localBound);
        if (n.sec) visit(n.sec, localBound);
        break;
      case 'mixed':
        visit(n.whole, localBound);
        visit(n.num, localBound);
        visit(n.den, localBound);
        break;
      case 'binary':
      case 'equation':
        visit(n.left, localBound);
        visit(n.right, localBound);
        break;
      case 'root':
        visit(n.index, localBound);
        visit(n.arg, localBound);
        break;
      case 'logBase':
        visit(n.base, localBound);
        visit(n.arg, localBound);
        break;
      case 'call2':
        visit(n.arg1, localBound);
        visit(n.arg2, localBound);
        break;
      case 'integral':
      case 'sum': {
        visit(n.lower, localBound);
        visit(n.upper, localBound);
        const nextBound = new Set(localBound);
        nextBound.add(n.variable);
        visit(n.body, nextBound);
        break;
      }
      case 'derivative': {
        visit(n.at, localBound);
        const nextBound = new Set(localBound);
        nextBound.add(n.variable);
        visit(n.body, nextBound);
        break;
      }
      default:
        break;
    }
  }

  visit(node, bound);
  return found;
}
