export const EPSILON = 'ε' as const;

export interface StateNode {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly isInitial: boolean;
  readonly isFinal: boolean;
}

export interface TransitionEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly symbols: readonly string[];
}

export interface Automaton {
  readonly states: readonly StateNode[];
  readonly transitions: readonly TransitionEdge[];
}

export type AutomatonKind = 'DFA' | 'NFA' | 'EPSILON_NFA';

const EPSILON_ALIASES = new Set(['ε', 'epsilon', 'eps', '\\e', 'λ', 'lambda', '']);

/**
 * Normalize a comma-separated symbol string into canonical, deduplicated symbols.
 * Empty/whitespace-only inputs return `[]` unless `allowEmptyAsEpsilon` is true.
 */
export function parseSymbols(
  raw: string,
  allowEmptyAsEpsilon = false
): string[] {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return allowEmptyAsEpsilon ? [EPSILON] : [];
  }

  const tokens = trimmed
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const normalized = tokens.map((token) =>
    EPSILON_ALIASES.has(token.toLowerCase()) ? EPSILON : token
  );

  return Array.from(new Set(normalized));
}

export function formatSymbols(symbols: readonly string[]): string {
  return symbols.join(', ');
}

export function extractAlphabet(automaton: Automaton): string[] {
  const alpha = new Set<string>();
  for (const t of automaton.transitions) {
    for (const sym of t.symbols) {
      if (sym !== EPSILON) {
        alpha.add(sym);
      }
    }
  }
  return Array.from(alpha).sort();
}
