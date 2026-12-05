import { Injectable, computed, signal } from '@angular/core';
import {
  Automaton,
  StateNode,
  TransitionEdge,
  extractAlphabet,
  parseSymbols,
} from '../core/models/automaton.model';
import { classifyAutomaton } from '../core/engine/simulator';

const MAX_HISTORY = 100;

@Injectable({
  providedIn: 'root',
})
export class AutomataStore {
  private readonly _automaton = signal<Automaton>({
    states: [],
    transitions: [],
  });
  private readonly _past = signal<Automaton[]>([]);
  private readonly _future = signal<Automaton[]>([]);

  private stateIdSeq = 0;
  private transitionIdSeq = 0;
  private dragStartSnapshot: Automaton | null = null;

  readonly automaton = this._automaton.asReadonly();
  readonly states = computed(() => this._automaton().states);
  readonly transitions = computed(() => this._automaton().transitions);
  readonly alphabet = computed(() => extractAlphabet(this._automaton()));
  readonly kind = computed(() => classifyAutomaton(this._automaton()));
  readonly canUndo = computed(() => this._past().length > 0);
  readonly canRedo = computed(() => this._future().length > 0);

  private commit(next: Automaton): void {
    const prev = this._automaton();
    this._past.update((stack) => {
      const updated = [...stack, prev];
      return updated.length > MAX_HISTORY
        ? updated.slice(updated.length - MAX_HISTORY)
        : updated;
    });
    this._future.set([]);
    this._automaton.set(next);
  }

  private syncCounters(automaton: Automaton): void {
    let maxS = -1;
    for (const s of automaton.states) {
      const m = /^s_(\d+)$|^(\d+)$|^q(\d+)$/.exec(s.id);
      if (m) {
        const n = Number(m[1] ?? m[2] ?? m[3]);
        if (!Number.isNaN(n)) maxS = Math.max(maxS, n);
      }
    }
    let maxT = -1;
    for (const t of automaton.transitions) {
      const m = /^t_(\d+)$|^(\d+)$/.exec(t.id);
      if (m) {
        const n = Number(m[1] ?? m[2]);
        if (!Number.isNaN(n)) maxT = Math.max(maxT, n);
      }
    }
    this.stateIdSeq = Math.max(maxS + 1, automaton.states.length);
    this.transitionIdSeq = Math.max(maxT + 1, automaton.transitions.length);
  }

  private nextStateLabel(): string {
    const existing = new Set(this._automaton().states.map((s) => s.name));
    let idx = 0;
    while (existing.has(`q${idx}`)) {
      idx++;
    }
    return `q${idx}`;
  }

  addState(x: number, y: number, customName?: string): StateNode {
    const current = this._automaton();
    const id = `s_${this.stateIdSeq++}`;
    const trimmed = customName?.trim();
    const newState: StateNode = {
      id,
      name: trimmed ? trimmed : this.nextStateLabel(),
      x,
      y,
      isInitial: current.states.length === 0,
      isFinal: false,
    };
    this.commit({
      ...current,
      states: [...current.states, newState],
    });
    return newState;
  }

  renameState(stateId: string, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    const current = this._automaton();
    const target = current.states.find((s) => s.id === stateId);
    if (!target || target.name === trimmed) return;
    this.commit({
      ...current,
      states: current.states.map((s) =>
        s.id === stateId ? { ...s, name: trimmed } : s
      ),
    });
  }

  beginDrag(): void {
    this.dragStartSnapshot = this._automaton();
  }

  moveStatePreview(stateId: string, x: number, y: number): void {
    this._automaton.update((current) => ({
      ...current,
      states: current.states.map((s) =>
        s.id === stateId ? { ...s, x, y } : s
      ),
    }));
  }

  commitDrag(): void {
    if (!this.dragStartSnapshot) return;
    const snapshot = this.dragStartSnapshot;
    this.dragStartSnapshot = null;

    const now = this._automaton();
    const moved = snapshot.states.some((prev, i) => {
      const cur = now.states[i];
      return !cur || cur.x !== prev.x || cur.y !== prev.y;
    });
    if (!moved) return;

    this._past.update((stack) => {
      const updated = [...stack, snapshot];
      return updated.length > MAX_HISTORY
        ? updated.slice(updated.length - MAX_HISTORY)
        : updated;
    });
    this._future.set([]);
  }

  setInitialState(stateId: string): void {
    const current = this._automaton();
    const target = current.states.find((s) => s.id === stateId);
    if (!target || target.isInitial) return;
    this.commit({
      ...current,
      states: current.states.map((s) => ({
        ...s,
        isInitial: s.id === stateId,
      })),
    });
  }

  toggleFinalState(stateId: string): void {
    const current = this._automaton();
    if (!current.states.some((s) => s.id === stateId)) return;
    this.commit({
      ...current,
      states: current.states.map((s) =>
        s.id === stateId ? { ...s, isFinal: !s.isFinal } : s
      ),
    });
  }

  removeState(stateId: string): void {
    const current = this._automaton();
    if (!current.states.some((s) => s.id === stateId)) return;
    const nextStates = current.states.filter((s) => s.id !== stateId);
    const nextTransitions = current.transitions.filter(
      (t) => t.from !== stateId && t.to !== stateId
    );
    if (nextStates.length === 0) {
      this.stateIdSeq = 0;
    }
    this.commit({
      states: nextStates,
      transitions: nextTransitions,
    });
  }

  /**
   * Add a transition between (from, to). If an edge already exists for the
   * exact ordered pair (from, to), merges its symbols canonically.
   */
  addTransition(
    from: string,
    to: string,
    rawSymbols: string | readonly string[]
  ): TransitionEdge | null {
    const symbols =
      typeof rawSymbols === 'string'
        ? parseSymbols(rawSymbols)
        : Array.from(new Set(rawSymbols.map((s) => s.trim()).filter(Boolean)));
    if (symbols.length === 0) return null;

    const current = this._automaton();
    if (
      !current.states.some((s) => s.id === from) ||
      !current.states.some((s) => s.id === to)
    ) {
      return null;
    }

    const existing = current.transitions.find(
      (t) => t.from === from && t.to === to
    );
    if (existing) {
      const merged = Array.from(new Set([...existing.symbols, ...symbols]));
      const updatedEdge: TransitionEdge = { ...existing, symbols: merged };
      this.commit({
        ...current,
        transitions: current.transitions.map((t) =>
          t.id === existing.id ? updatedEdge : t
        ),
      });
      return updatedEdge;
    }

    const newEdge: TransitionEdge = {
      id: `t_${this.transitionIdSeq++}`,
      from,
      to,
      symbols,
    };
    this.commit({
      ...current,
      transitions: [...current.transitions, newEdge],
    });
    return newEdge;
  }

  updateTransitionSymbols(
    transitionId: string,
    rawSymbols: string | readonly string[]
  ): void {
    const symbols =
      typeof rawSymbols === 'string'
        ? parseSymbols(rawSymbols)
        : Array.from(new Set(rawSymbols.map((s) => s.trim()).filter(Boolean)));
    if (symbols.length === 0) {
      this.removeTransition(transitionId);
      return;
    }
    const current = this._automaton();
    if (!current.transitions.some((t) => t.id === transitionId)) return;
    this.commit({
      ...current,
      transitions: current.transitions.map((t) =>
        t.id === transitionId ? { ...t, symbols } : t
      ),
    });
  }

  removeTransition(transitionId: string): void {
    const current = this._automaton();
    if (!current.transitions.some((t) => t.id === transitionId)) return;
    this.commit({
      ...current,
      transitions: current.transitions.filter((t) => t.id !== transitionId),
    });
  }

  replaceAutomaton(next: Automaton, pushHistory = true): void {
    this.syncCounters(next);
    if (pushHistory) {
      this.commit(next);
    } else {
      this._past.set([]);
      this._future.set([]);
      this._automaton.set(next);
    }
  }

  clearAutomaton(): void {
    if (
      this._automaton().states.length === 0 &&
      this._automaton().transitions.length === 0
    ) {
      return;
    }
    this.stateIdSeq = 0;
    this.transitionIdSeq = 0;
    this.commit({ states: [], transitions: [] });
  }

  undo(): void {
    const past = this._past();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    const current = this._automaton();
    this._past.set(past.slice(0, -1));
    this._future.update((f) => [current, ...f]);
    this._automaton.set(previous);
    this.syncCounters(previous);
  }

  redo(): void {
    const future = this._future();
    if (future.length === 0) return;
    const next = future[0];
    const current = this._automaton();
    this._future.set(future.slice(1));
    this._past.update((p) => [...p, current]);
    this._automaton.set(next);
    this.syncCounters(next);
  }
}
