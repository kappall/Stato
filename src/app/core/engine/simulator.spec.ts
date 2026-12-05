import {
  Automaton,
  EPSILON,
  extractAlphabet,
  formatSymbols,
  parseSymbols,
} from '../models/automaton.model';
import {
  classifyAutomaton,
  computeEpsilonClosure,
  runSimulation,
} from './simulator';

describe('Automaton model & simulator', () => {
  it('parses and normalizes symbols including epsilon aliases', () => {
    expect(parseSymbols('a, b, a')).toEqual(['a', 'b']);
    expect(parseSymbols('epsilon, eps, \\e, λ, ε')).toEqual([EPSILON]);
    expect(parseSymbols('   ')).toEqual([]);
    expect(parseSymbols('   ', true)).toEqual([EPSILON]);
    expect(formatSymbols(['0', '1'])).toBe('0, 1');
  });

  it('extracts sorted alphabet excluding epsilon', () => {
    const a: Automaton = {
      states: [
        { id: '0', name: 'q0', x: 0, y: 0, isInitial: true, isFinal: false },
      ],
      transitions: [
        { id: 't0', from: '0', to: '0', symbols: ['b', EPSILON, 'a'] },
      ],
    };
    expect(extractAlphabet(a)).toEqual(['a', 'b']);
  });

  it('classifies DFA, NFA, and EPSILON_NFA accurately', () => {
    const baseStates = [
      { id: '0', name: 'q0', x: 0, y: 0, isInitial: true, isFinal: false },
      { id: '1', name: 'q1', x: 100, y: 0, isInitial: false, isFinal: true },
    ];
    expect(
      classifyAutomaton({
        states: baseStates,
        transitions: [{ id: 't0', from: '0', to: '1', symbols: ['a', 'b'] }],
      })
    ).toBe('DFA');

    expect(
      classifyAutomaton({
        states: baseStates,
        transitions: [
          { id: 't0', from: '0', to: '0', symbols: ['a'] },
          { id: 't1', from: '0', to: '1', symbols: ['a'] },
        ],
      })
    ).toBe('NFA');

    expect(
      classifyAutomaton({
        states: baseStates,
        transitions: [{ id: 't0', from: '0', to: '1', symbols: [EPSILON] }],
      })
    ).toBe('EPSILON_NFA');
  });

  it('simulates DFA accept, reject, empty string, and dead transition', () => {
    const dfa: Automaton = {
      states: [
        { id: '0', name: 'q0', x: 0, y: 0, isInitial: true, isFinal: true },
        { id: '1', name: 'q1', x: 100, y: 0, isInitial: false, isFinal: false },
      ],
      transitions: [
        { id: 't0', from: '0', to: '0', symbols: ['0'] },
        { id: 't1', from: '0', to: '1', symbols: ['1'] },
        { id: 't2', from: '1', to: '1', symbols: ['0'] },
        { id: 't3', from: '1', to: '0', symbols: ['1'] },
      ],
    };

    expect(runSimulation(dfa, '').accepted).toBe(true);
    expect(runSimulation(dfa, '0110').accepted).toBe(true);
    expect(runSimulation(dfa, '010').accepted).toBe(false);

    const dead = runSimulation(dfa, '0x1');
    expect(dead.accepted).toBe(false);
    expect(dead.steps.length).toBe(3); // start + '0' + dead 'x'
  });

  it('terminates on epsilon cycles and records traversed transition IDs', () => {
    const enfa: Automaton = {
      states: [
        { id: '0', name: 'q0', x: 0, y: 0, isInitial: true, isFinal: false },
        { id: '1', name: 'q1', x: 100, y: 0, isInitial: false, isFinal: false },
        { id: '2', name: 'q2', x: 200, y: 0, isInitial: false, isFinal: true },
      ],
      transitions: [
        { id: 'e1', from: '0', to: '1', symbols: [EPSILON] },
        { id: 'e2', from: '1', to: '0', symbols: [EPSILON] },
        { id: 't1', from: '1', to: '2', symbols: ['a'] },
      ],
    };

    const closure = computeEpsilonClosure(['0'], enfa.transitions);
    expect(new Set(closure.states)).toEqual(new Set(['0', '1']));
    expect(new Set(closure.transitionIds)).toEqual(new Set(['e1', 'e2']));

    const res = runSimulation(enfa, 'a');
    expect(res.accepted).toBe(true);
    expect(res.kind).toBe('EPSILON_NFA');
    expect(res.steps[1].traversedTransitionIds).toContain('t1');
  });

  it('reports NO_INITIAL_STATE cleanly when missing initial state', () => {
    const res = runSimulation(
      {
        states: [{ id: '0', name: 'q0', x: 0, y: 0, isInitial: false, isFinal: true }],
        transitions: [],
      },
      'a'
    );
    expect(res.accepted).toBe(false);
    expect(res.error).toBe('NO_INITIAL_STATE');
  });
});
