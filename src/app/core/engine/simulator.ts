import {
  Automaton,
  AutomatonKind,
  EPSILON,
  StateNode,
  TransitionEdge,
} from '../models/automaton.model';

export interface SimulationStep {
  readonly stepNumber: number;
  readonly currentStates: readonly string[];
  readonly remainingInput: string;
  readonly consumedSymbol: string | null;
  readonly transitionTaken: string | null;
  readonly traversedTransitionIds: readonly string[];
  readonly isAccepting: boolean;
  readonly message: string;
}

export interface SimulationResult {
  readonly accepted: boolean;
  readonly steps: readonly SimulationStep[];
  readonly finalStates: readonly string[];
  readonly kind: AutomatonKind;
  readonly isDFA: boolean;
  readonly error?: 'NO_INITIAL_STATE';
}

export function classifyAutomaton(automaton: Automaton): AutomatonKind {
  for (const t of automaton.transitions) {
    if (t.symbols.includes(EPSILON)) {
      return 'EPSILON_NFA';
    }
  }

  for (const state of automaton.states) {
    const seen = new Set<string>();
    for (const t of automaton.transitions) {
      if (t.from !== state.id) continue;
      for (const sym of t.symbols) {
        if (seen.has(sym)) {
          return 'NFA';
        }
        seen.add(sym);
      }
    }
  }

  return 'DFA';
}

export function computeEpsilonClosure(
  stateIds: readonly string[],
  transitions: readonly TransitionEdge[]
): { states: string[]; transitionIds: string[] } {
  const closure = new Set<string>(stateIds);
  const transitionIds = new Set<string>();
  const stack = [...stateIds];

  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const trans of transitions) {
      if (trans.from === current && trans.symbols.includes(EPSILON)) {
        transitionIds.add(trans.id);
        if (!closure.has(trans.to)) {
          closure.add(trans.to);
          stack.push(trans.to);
        }
      }
    }
  }

  return {
    states: Array.from(closure),
    transitionIds: Array.from(transitionIds),
  };
}

function isAnyStateFinal(
  stateIds: readonly string[],
  stateMap: ReadonlyMap<string, StateNode>
): boolean {
  return stateIds.some((id) => stateMap.get(id)?.isFinal === true);
}

function getStateNames(
  stateIds: readonly string[],
  stateMap: ReadonlyMap<string, StateNode>
): string[] {
  return stateIds.map((id) => stateMap.get(id)?.name ?? id);
}

export function runSimulation(
  automaton: Automaton,
  inputString: string
): SimulationResult {
  const { states, transitions } = automaton;
  const stateMap = new Map<string, StateNode>(states.map((s) => [s.id, s]));
  const kind = classifyAutomaton(automaton);
  const isDFA = kind === 'DFA';
  const steps: SimulationStep[] = [];

  const initialState = states.find((s) => s.isInitial);
  if (!initialState) {
    return {
      accepted: false,
      steps: [
        {
          stepNumber: 0,
          currentStates: [],
          remainingInput: inputString,
          consumedSymbol: null,
          transitionTaken: null,
          traversedTransitionIds: [],
          isAccepting: false,
          message: 'No initial state defined. Mark a state as initial first.',
        },
      ],
      finalStates: [],
      kind,
      isDFA,
      error: 'NO_INITIAL_STATE',
    };
  }

  let currentStates: string[] = [initialState.id];
  let initialEpsIds: string[] = [];

  if (kind === 'EPSILON_NFA') {
    const closure = computeEpsilonClosure(currentStates, transitions);
    currentStates = closure.states;
    initialEpsIds = closure.transitionIds;
  }

  steps.push({
    stepNumber: 0,
    currentStates: [...currentStates],
    remainingInput: inputString,
    consumedSymbol: null,
    transitionTaken: null,
    traversedTransitionIds: initialEpsIds,
    isAccepting: isAnyStateFinal(currentStates, stateMap),
    message: `Starting at ${getStateNames(currentStates, stateMap).join(', ')}`,
  });

  const chars = Array.from(inputString);
  for (let i = 0; i < chars.length; i++) {
    const symbol = chars[i];
    const nextStatesSet = new Set<string>();
    const usedIds = new Set<string>();

    for (const stateId of currentStates) {
      for (const trans of transitions) {
        if (trans.from === stateId && trans.symbols.includes(symbol)) {
          usedIds.add(trans.id);
          nextStatesSet.add(trans.to);
        }
      }
    }

    let nextStates = Array.from(nextStatesSet);
    if (kind === 'EPSILON_NFA' && nextStates.length > 0) {
      const closure = computeEpsilonClosure(nextStates, transitions);
      nextStates = closure.states;
      for (const id of closure.transitionIds) usedIds.add(id);
    }

    const nextNames = getStateNames(nextStates, stateMap).join(', ');
    steps.push({
      stepNumber: i + 1,
      currentStates: nextStates,
      remainingInput: chars.slice(i + 1).join(''),
      consumedSymbol: symbol,
      transitionTaken:
        nextStates.length > 0
          ? `δ on '${symbol}' → ${nextNames}`
          : `No transition for '${symbol}'`,
      traversedTransitionIds: Array.from(usedIds),
      isAccepting: isAnyStateFinal(nextStates, stateMap),
      message:
        nextStates.length > 0
          ? `Read '${symbol}', active: ${nextNames}`
          : `Read '${symbol}', no valid transition — REJECTED`,
    });

    if (nextStates.length === 0) {
      return {
        accepted: false,
        steps,
        finalStates: [],
        kind,
        isDFA,
      };
    }

    currentStates = nextStates;
  }

  const accepted = isAnyStateFinal(currentStates, stateMap);
  const finalNames = getStateNames(currentStates, stateMap).join(', ');

  steps.push({
    stepNumber: steps.length,
    currentStates: [...currentStates],
    remainingInput: '',
    consumedSymbol: null,
    transitionTaken: null,
    traversedTransitionIds: [],
    isAccepting: accepted,
    message: accepted
      ? `ACCEPTED — ended in accepting state(s): ${finalNames}`
      : `REJECTED — ended in non-accepting state(s): ${finalNames}`,
  });

  return {
    accepted,
    steps,
    finalStates: currentStates,
    kind,
    isDFA,
  };
}
