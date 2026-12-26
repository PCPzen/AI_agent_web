import { tool } from 'ai';
import { z } from 'zod';

type Token =
  | { type: 'number'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | '%' }
  | { type: 'lparen' }
  | { type: 'rparen' };

function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  const cleaned = expression.replace(/,/g, '').trim();
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        if (cleaned[i] === '.') {
          dotCount++;
          if (dotCount > 1) {
            throw new Error(`Invalid number format near "${numStr}."`);
          }
        }
        numStr += cleaned[i];
        i++;
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid number "${numStr}"`);
      }
      tokens.push({ type: 'number', value });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '%') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '×') {
      tokens.push({ type: 'op', value: '*' });
      i++;
      continue;
    }

    if (ch === '÷') {
      tokens.push({ type: 'op', value: '/' });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    throw new Error(`Unsupported character "${ch}" at position ${i + 1}`);
  }

  return tokens;
}

class ExpressionParser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): number {
    if (this.tokens.length === 0) {
      throw new Error('Expression is empty.');
    }
    const value = this.parseAddSub();
    if (this.pos < this.tokens.length) {
      throw new Error('Unexpected trailing token in expression.');
    }
    if (!Number.isFinite(value)) {
      throw new Error('Calculation resulted in a non-finite number (overflow or division by zero).');
    }
    return value;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();

    while (true) {
      const next = this.peek();
      if (next?.type === 'op' && (next.value === '+' || next.value === '-')) {
        this.consume();
        const right = this.parseMulDiv();
        left = next.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }

    return left;
  }

  private parseMulDiv(): number {
    let left = this.parseUnary();

    while (true) {
      const next = this.peek();
      if (next?.type === 'op' && (next.value === '*' || next.value === '/')) {
        this.consume();
        const right = this.parseUnary();
        if (next.value === '/') {
          if (right === 0) {
            throw new Error('Division by zero is not allowed.');
          }
          left = left / right;
        } else {
          left = left * right;
        }
      } else {
        break;
      }
    }

    return left;
  }

  private parseUnary(): number {
    const next = this.peek();
    if (next?.type === 'op' && (next.value === '+' || next.value === '-')) {
      this.consume();
      const operand = this.parseUnary();
      return next.value === '-' ? -operand : operand;
    }
    return this.parsePower();
  }

  private parsePower(): number {
    const base = this.parsePostfix();
    const next = this.peek();
    if (next?.type === 'op' && next.value === '^') {
      this.consume();
      const exponent = this.parseUnary();
      return Math.pow(base, exponent);
    }
    return base;
  }

  private parsePostfix(): number {
    let value = this.parsePrimary();
    while (true) {
      const next = this.peek();
      if (next?.type === 'op' && next.value === '%') {
        this.consume();
        value = value / 100;
      } else {
        break;
      }
    }
    return value;
  }

  private parsePrimary(): number {
    const token = this.peek();
    if (!token) {
      throw new Error('Unexpected end of expression.');
    }

    if (token.type === 'number') {
      this.consume();
      return token.value;
    }

    if (token.type === 'lparen') {
      this.consume();
      const inner = this.parseAddSub();
      const closing = this.peek();
      if (closing?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")".');
      }
      this.consume();
      return inner;
    }

    throw new Error('Unexpected token in expression.');
  }
}

export function evaluateMathExpression(expression: string): number {
  const tokens = tokenize(expression);
  const parser = new ExpressionParser(tokens);
  const raw = parser.parse();
  return Math.abs(raw) < 1e-15 ? 0 : Number(raw.toPrecision(12));
}

export const calculateExpression = tool({
  description:
    'Safely evaluate a mathematical expression supporting +, -, *, /, ^ (power), parentheses, and postfix percentages (e.g. "15%" = 0.15, "2500 * 7%"). Use this for all non-trivial calculations.',
  inputSchema: z.object({
    expression: z
      .string()
      .min(1)
      .max(200)
      .describe('Mathematical expression to evaluate, e.g. "(1250 * 1.07) + 500 * 15%"'),
  }),
  execute: async ({ expression }) => {
    try {
      const result = evaluateMathExpression(expression);
      return {
        ok: true,
        expression: expression.trim(),
        result,
        formatted: result.toLocaleString('en-US', { maximumFractionDigits: 10 }),
      };
    } catch (err) {
      return {
        ok: false,
        expression: expression.trim(),
        error: err instanceof Error ? err.message : 'Failed to evaluate expression.',
      };
    }
  },
});
